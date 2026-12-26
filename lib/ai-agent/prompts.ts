/** Turns a job into one request for Claude. */
import type { Database } from "@/lib/db/client";
import type { AgentRequest } from "./claude";
import type { AiJobInput, AiJobType } from "./jobs";
import { countryFacts, loadSiteContent, type SiteContent, type SourceArticle } from "./content";

export const ARTICLE_MAX_TOKENS = 20_000;
const KEYWORDS_MAX_TOKENS = 8_000;

const RULES = `You write for ESIMPROVE (esimprove.com), an online shop for prepaid travel eSIM data plans. Your reader is a traveller who wants a clear, correct answer before a trip. A person reads every article before it is published.

Rules for everything you write:
- Simple English: short sentences, common words, no filler and no hype.
- Only state facts you were given here or that are well known and stable. If you are not sure about something (a law, a price, an app block, a network), leave it out or tell the reader to check it.
- Never invent numbers: no search volumes, rankings, traffic, statistics, reviews, quotes, tests or personal experiences.
- Never write prices. They change, and the page shows a live price table. Link to the country page for prices.
- Do not say where the company or its owner is based.
- White-hat only: no keyword stuffing, no text written only for search engines, no attacks on competitors.
- Known product facts: plans are data only unless a plan page says otherwise (no phone number, calls or SMS); the phone must support eSIM and be carrier-unlocked; the eSIM is delivered online as a QR code; the usual SIM can stay in the phone, so WhatsApp keeps its number.`;

const ARTICLE_FORM = `Fields to return:
- title: the page heading, 30 to 60 characters.
- slug: lowercase words with hyphens, short.
- excerpt: 1 or 2 sentences for the blog list.
- seoTitle: about 55 characters, at most 60. metaDescription: 120 to 155 characters.
- countrySlug: the slug of the one country page this article is about, copied from the list, or "" if it is not about one country.
- bodyHtml: the article, 900 to 1400 words. The first two sentences answer the main question. Then 4 to 7 <h2> sections, with <h3>, <ul>, <ol> or <table> where they help. Use only p, h2, h3, ul, ol, li, strong, em, a and table tags. No <h1>, images, scripts, styles or FAQ section.
- Links in bodyHtml: use only paths from the lists below, exactly as written, in normal sentences. Link the country page at least once when the article is about a country, and 2 to 4 other useful pages.
- faq: 3 to 5 questions a traveller really asks, with short plain-text answers that do not repeat the article word for word.
- changes: for a new article return []. For an improved article, list what you changed in 3 to 8 short sentences.`;

function countryList(content: SiteContent): string {
  return content.destinations.map((item) => `${item.name}: /destinations/${item.slug}`).join("\n");
}

function articleList(content: SiteContent): string {
  return content.live.filter((item) => item.lang === "en").map((item) => `${item.title}: /blog/${item.slug}`).join("\n");
}

const OTHER_PAGES = "Phones that work with eSIM: /compatibility\nAll plans: /plans\nAll countries: /destinations\nInstall guides: /guides\nRefund policy: /legal/refunds";

function siteLists(content: SiteContent): string {
  const waiting = content.waitingTitles.length ? `\n\n<drafts_waiting>\n${content.waitingTitles.join("\n")}\n</drafts_waiting>` : "";
  return `<country_pages>\n${countryList(content)}\n</country_pages>\n\n<published_articles>\n${articleList(content)}\n</published_articles>${waiting}\n\n<other_pages>\n${OTHER_PAGES}\n</other_pages>`;
}

async function factsFor(db: Database, content: SiteContent, slug: string | undefined): Promise<string> {
  const destination = content.destinations.find((item) => item.slug === slug);
  return destination ? `\n\n<plan_facts>\n${await countryFacts(db, destination)}\n</plan_facts>` : "";
}

function sourceText(source: SourceArticle): string {
  const faq = source.faq.map((item) => `Q: ${item.question}\nA: ${item.answer}`).join("\n");
  return `<old_article address="/blog/${source.slug}">\nTitle: ${source.title}\nSEO title: ${source.seoTitle}\nMeta description: ${source.description}\nExcerpt: ${source.excerpt}\nCountry page: ${source.countrySlug || "none"}\n\n${source.html}\n\n${faq}\n</old_article>`;
}

const LANGUAGE = { en: "English", es: "Spanish", fr: "French", ar: "Arabic" } as const;

export async function buildAgentRequest(db: Database, type: AiJobType, input: AiJobInput): Promise<AgentRequest> {
  const content = await loadSiteContent(db);
  const lists = siteLists(content);

  if (type === "keywords") {
    const about = input.topic ? `Focus on: ${input.topic}\n\n` : "";
    return {
      output: "keywords",
      system: RULES,
      maxTokens: KEYWORDS_MAX_TOKENS,
      user: `${lists}\n\n${about}Suggest 12 new article topics for the blog. For each give:
- keyword: the words a traveller would type into Google.
- titleIdea: an article title.
- countrySlug: the slug of the country page it should link to, copied from the list, or "".
- why: one short sentence on what the traveller needs and how the shop helps.

Skip anything a published article or waiting draft already answers. Prefer specific questions this shop can really answer over broad words. You have no search data, so do not mention search volume, difficulty, rankings or traffic.`,
    };
  }

  if (type === "improve") {
    const source = content.live.find((item) => item.ref === input.source);
    if (!source) throw new Error("The article to improve is no longer published.");
    return {
      output: "article",
      system: `${RULES}\n\n${ARTICLE_FORM}`,
      maxTokens: ARTICLE_MAX_TOKENS,
      user: `${lists}${await factsFor(db, content, source.countrySlug)}\n\n${sourceText(source)}\n\nImprove the old article above. Write it in ${LANGUAGE[source.lang]}. Keep its topic, its correct facts and its useful links (you may also keep links to other websites that are already in it). Answer the main question sooner, add what a traveller would still ask, remove repetition, prices, anything out of date and sentences that point to a box or summary that is not in the text, and fix the title, SEO title and meta description if they are weak. Keep good parts as they are. Return the full new article. Its address stays the same, so return the slug "${source.slug}".`,
    };
  }

  const topic = input.topic
    ? `Write a new article about: ${input.topic}`
    : "Choose the most useful topic that no published article or waiting draft answers yet, preferably about one country page, and write a new article about it.";
  return {
    output: "article",
    system: `${RULES}\n\n${ARTICLE_FORM}`,
    maxTokens: ARTICLE_MAX_TOKENS,
    user: `${lists}${await factsFor(db, content, input.countrySlug)}\n\n${topic}${input.countrySlug ? `\nThe country page to link to: /destinations/${input.countrySlug}` : ""}\nWrite it in English. Do not repeat an article that already exists; link to it instead.`,
  };
}
