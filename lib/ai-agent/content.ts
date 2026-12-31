/** What the agent knows about the site: country pages, articles and allowed links. */
import type { Database } from "@/lib/db/client";
import { getAllPublishedPlansUncached, getDestinations, type DestinationSummary, type PlanSummary } from "@/lib/catalog";
import { destinationFacts } from "@/lib/destination-facts";
import { formatData } from "@/lib/money";
import { listBlogArticlesAdmin, type BlogArticleWithRelations } from "@/lib/blog";
import { blogArticlePath, loadAllBlogMeta, type BlogArticleMeta, type BlogFaqItem } from "@/lib/blog-meta";
import { EDITORIAL_ARTICLES, type EditorialArticle } from "@/lib/editorial";
import { TRAVEL_GUIDES, type TravelGuide } from "@/lib/travel-guides";
import { guides } from "@/lib/guides";
import { SITEMAP_STATIC_PATHS } from "@/lib/sitemap";
import { publishedOverrides } from "@/lib/blog-overrides";

export interface SourceArticle {
  /** "cms:<id>" or "builtin:<slug>". */
  ref: string;
  slug: string;
  title: string;
  seoTitle: string;
  description: string;
  excerpt: string;
  html: string;
  faq: BlogFaqItem[];
  countrySlug: string;
  categorySlug: string;
  lang: BlogArticleMeta["lang"];
  updatedAt: Date;
}

const BUILT_IN: (EditorialArticle | TravelGuide)[] = [...EDITORIAL_ARTICLES, ...TRAVEL_GUIDES];

export function isBuiltInSlug(slug: string): boolean {
  return BUILT_IN.some((article) => article.slug === slug);
}

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inlineHtml(text: string): string {
  return esc(text)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function blockHtml(block: EditorialArticle["body"][number] | TravelGuide["body"][number], cta: string): string {
  if (typeof block === "string") return `<p>${inlineHtml(block)}</p>`;
  if ("direct" in block) return `<p>${inlineHtml(block.direct)}</p>`;
  if ("h2" in block) return `<h2>${inlineHtml(block.h2)}</h2>`;
  if ("h3" in block) return `<h3>${inlineHtml(block.h3)}</h3>`;
  if ("ul" in block) return `<ul>${block.ul.map((item) => `<li>${inlineHtml(item)}</li>`).join("")}</ul>`;
  if ("ol" in block) return `<ol>${block.ol.map((item) => `<li>${inlineHtml(item)}</li>`).join("")}</ol>`;
  if ("tip" in block) return `<p>${inlineHtml(block.tip)}</p>`;
  if ("note" in block) return `<p>${inlineHtml(block.note)}</p>`;
  if ("table" in block) {
    const head = block.table.head.map((cell) => `<th>${inlineHtml(cell)}</th>`).join("");
    const rows = block.table.rows.map((row) => `<tr>${row.map((cell) => `<td>${inlineHtml(cell)}</td>`).join("")}</tr>`).join("");
    return `<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  }
  if ("cta" in block) return `<p>${inlineHtml(block.cta.body)} <a href="${esc(block.cta.href)}">${esc(block.cta.label)}</a></p>`;
  if ("button" in block) return cta;
  // Live price boxes: the page shows a live price table for the country instead.
  return "";
}

export function builtInSource(article: EditorialArticle | TravelGuide): SourceArticle {
  const guide = "cta" in article ? article : null;
  const cta = guide ? `<p><a href="${esc(guide.cta.href)}">${esc(guide.cta.label)}</a></p>` : "";
  const facts = guide?.keyFacts.length
    ? `<ul>${guide.keyFacts.map((row) => `<li>${row.map(inlineHtml).join(": ")}</li>`).join("")}</ul>`
    : "";
  const steps = guide?.howTo ? `<h2>${esc(guide.howTo.name)}</h2><ol>${guide.howTo.steps.map((step) => `<li>${inlineHtml(step)}</li>`).join("")}</ol>` : "";
  const references =
    "references" in article && article.references.length
      ? `<h2>Sources</h2><ul>${article.references.map((item) => `<li><a href="${esc(item.url)}">${esc(item.label)}</a> (${esc(item.publisher)})</li>`).join("")}</ul>`
      : "";
  const plain = (text: string) => text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");
  return {
    ref: `builtin:${article.slug}`,
    slug: article.slug,
    title: article.title,
    seoTitle: article.seoTitle,
    description: article.description,
    excerpt: article.excerpt,
    html: `<p>${inlineHtml(article.quickAnswer)}</p>${facts}${article.body.map((block) => blockHtml(block, cta)).join("")}${steps}${references}`,
    faq: article.faq.map((item) => ({ question: plain(item.q), answer: plain(item.a) })),
    countrySlug: guide ? (guide.destination ?? "") : ((article as EditorialArticle).destinations[0] ?? ""),
    categorySlug: article.category,
    lang: "en",
    updatedAt: new Date(`${article.updatedAt}T00:00:00Z`),
  };
}

function cmsSource(article: BlogArticleWithRelations, meta: BlogArticleMeta | undefined): SourceArticle {
  return {
    ref: `cms:${article.id}`,
    slug: article.slug,
    title: article.title,
    seoTitle: article.seoTitle,
    description: article.seoDescription,
    excerpt: article.excerpt,
    html: article.bodyHtml,
    faq: meta?.faq ?? [],
    countrySlug: meta?.countrySlug ?? "",
    categorySlug: article.categorySlug ?? "",
    lang: meta?.lang ?? "en",
    updatedAt: article.updatedAt,
  };
}

export interface SiteContent {
  destinations: DestinationSummary[];
  /** Every article visitors can read now. An admin article wins over a built-in one with the same address. */
  live: SourceArticle[];
  /** Titles of drafts and scheduled articles, so the agent does not write the same twice. */
  waitingTitles: string[];
  /** Paths the agent may link to. */
  paths: Set<string>;
}

export async function loadSiteContent(db: Database): Promise<SiteContent> {
  const [destinations, { articles }, meta, overrides] = await Promise.all([
    getDestinations(db),
    listBlogArticlesAdmin(db),
    loadAllBlogMeta(db),
    publishedOverrides(db),
  ]);
  const cms = articles.filter((article) => article.status === "published" && (!isBuiltInSlug(article.slug) || overrides.has(article.slug))).map((article) => cmsSource(article, meta.get(article.id)));
  const live = [...cms, ...BUILT_IN.filter((article) => !overrides.has(article.slug)).map(builtInSource)];
  return {
    destinations,
    live,
    waitingTitles: articles.filter((article) => article.status !== "published").map((article) => article.title),
    paths: new Set([
      "/",
      ...SITEMAP_STATIC_PATHS.filter(Boolean),
      ...destinations.map((item) => `/destinations/${item.slug}`),
      ...guides.map((item) => `/guides/${item.slug}`),
      ...live.map((item) => blogArticlePath(item.slug, item.lang)),
    ]),
  };
}

export async function findSource(db: Database, ref: string): Promise<SourceArticle | null> {
  return (await loadSiteContent(db)).live.find((article) => article.ref === ref) ?? null;
}

/** Plan facts for the prompt, without prices: prices change, the page shows them live. */
export async function countryFacts(db: Database, destination: DestinationSummary, all?: PlanSummary[]): Promise<string> {
  const plans: PlanSummary[] = (all ?? (await getAllPublishedPlansUncached(db))).filter((plan) => plan.destinationId === destination.id);
  const facts = destinationFacts(plans);
  if (!facts) return `${destination.name}: no plans on sale now.`;
  return [
    `${destination.name} (page: /destinations/${destination.slug})`,
    `${facts.planCount} plans, ${formatData(facts.minDataMb)} to ${formatData(facts.maxDataMb)}, valid ${facts.minValidityDays} to ${facts.maxValidityDays} days`,
    facts.networks.length ? `networks: ${facts.networks.join(", ")}` : "networks: not listed",
    facts.has5G ? "5G on some plans" : "5G is not listed",
    facts.allDataOnly ? "all plans are data only (no phone number, calls or SMS)" : "most plans are data only",
  ].join("; ");
}
