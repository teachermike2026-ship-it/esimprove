/** Starts jobs, prepares the request for Claude and saves the answer. */
import { z } from "zod";
import type { Database } from "@/lib/db/client";
import { recordAudit } from "@/lib/audit";
import { articleSchema, keywordsSchema, maxCostMicroUsd, mistakesSchema, promoteSchema, type AgentOutcome, type WebSearch } from "./claude";
import { checkContent } from "./check";
import { loadSiteContent, type SiteContent } from "./content";
import { saveAgentDraft } from "./drafts";
import {
  claimJob,
  createDailyJob,
  createJob,
  dailyDraftIsDue,
  finishJob,
  recordJobCost,
  type AiJob,
  type AiJobInput,
  type AiJobResult,
  type AiJobType,
  type CheckFinding,
  type CreateJobResult,
} from "./jobs";
import { htmlToText } from "@/lib/sanitize";
import { BRAND_SEARCH, buildAgentRequest, buildAgentTask, knownPaths } from "./prompts";
import { siteCheckSchema } from "./site-check";
import { runAgentTask, type AgentTask } from "./work";

const taskMaxCost = (task: AgentTask) => (task.output === "site" ? 0 : maxCostMicroUsd(task));

export function claudeKeyIsSet(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

/** Hands a queued job to the worker. Throws when the worker cannot be reached. */
export type Dispatch = (jobId: string) => Promise<void>;

export const MISSING_KEY_ERROR = "Claude is not connected yet. Add ANTHROPIC_API_KEY in Netlify, then deploy again.";

async function dispatchOrFail(db: Database, job: AiJob, dispatch: Dispatch): Promise<CreateJobResult> {
  try {
    await dispatch(job.id);
    return { ok: true, job };
  } catch (error) {
    console.error("AI agent worker could not be started", error instanceof Error ? error.name : "unknown error");
    const message = "The background worker could not be started. Nothing was charged. Try again.";
    await finishJob(db, job.id, { error: message });
    return { ok: false, error: message };
  }
}

export async function startAgentJob(
  db: Database,
  input: { type: AiJobType; actorId: string; input: AiJobInput },
  dispatch: Dispatch,
): Promise<CreateJobResult> {
  if (input.type === "check") {
    const created = await createJob(db, { ...input, reserveMicroUsd: 0 });
    if (!created.ok) return created;
    if (!(await claimJob(db, created.job.id))) return { ok: false, error: "The check could not be started. Try again." };
    await recordJobCost(db, created.job.id, { usage: null, billed: false });
    try {
      await finishJob(db, created.job.id, { result: await checkContent(db) });
      return created;
    } catch (error) {
      console.error("AI agent check failed", error instanceof Error ? error.name : "unknown error");
      const message = "The check could not be finished. Try again.";
      await finishJob(db, created.job.id, { error: message });
      return { ok: false, error: message };
    }
  }
  if (input.type !== "site" && !claudeKeyIsSet()) return { ok: false, error: MISSING_KEY_ERROR };
  let request: AgentTask;
  try {
    request = await buildAgentTask(db, input.type, input.input);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The job could not be prepared." };
  }
  const created = await createJob(db, { ...input, reserveMicroUsd: taskMaxCost(request) });
  if (!created.ok) return created;
  await recordAudit(db, {
    actorType: "admin",
    actorId: input.actorId,
    action: `ai_agent.${input.type}`,
    entityType: "ai_agent_job",
    entityId: created.job.id,
  });
  return dispatchOrFail(db, created.job, dispatch);
}

/** Called by the 15-minute site worker. Does nothing unless the switch is on and today's draft is due. */
export async function startDailyDraft(db: Database, dispatch: Dispatch, now = new Date()): Promise<string> {
  if (!(await dailyDraftIsDue(db, now))) return "not due";
  if (!claudeKeyIsSet()) return "no key";
  const request = await buildAgentRequest(db, "write", {});
  const created = await createDailyJob(db, maxCostMicroUsd(request), now);
  if (!created) return "not due";
  if (!created.ok) return "limit";
  return (await dispatchOrFail(db, created.job, dispatch)).ok ? "started" : "failed";
}

/** The worker's first call: takes the job and gets the request for Claude. */
export async function claimAgentRequest(db: Database, jobId: string): Promise<AgentTask | null> {
  const job = await claimJob(db, jobId);
  if (!job) return null;
  try {
    const request = await buildAgentTask(db, job.type, job.input);
    // The site may have grown since the job was created: never ask for more than was reserved.
    if (taskMaxCost(request) > job.reservedMicroUsd) throw new Error("The job became larger than planned. Start it again.");
    return request;
  } catch (error) {
    await recordJobCost(db, jobId, { usage: null, billed: false });
    await finishJob(db, jobId, { error: error instanceof Error ? error.message : "The job could not be prepared." });
    return null;
  }
}

const usageSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  cacheWrite5mTokens: z.number().int().nonnegative(),
  cacheWrite1hTokens: z.number().int().nonnegative(),
  cacheReadTokens: z.number().int().nonnegative(),
  webSearches: z.number().int().nonnegative().optional(),
});

export const outcomeSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), text: z.string().max(400_000), usage: usageSchema, corrections: z.array(z.string()).nullish(), checkError: z.string().max(500).optional(), found: z.array(z.string()).max(500).optional(), searches: z.array(z.object({ words: z.string().max(500), pages: z.array(z.object({ title: z.string(), url: z.string() })).max(50) })).max(20).optional() }),
  z.object({ ok: z.literal(false), error: z.string().max(500), usage: usageSchema.nullable(), billed: z.boolean() }),
]);

const INVENTED_NUMBERS = /\d[\d,.]*\s*k?\s*(?:monthly\s+)?(?:searches|visits|visitors|clicks|impressions)|search volume|keyword difficulty/i;

const MAX_FINDINGS = 150;

function siteResult(text: string): AiJobResult {
  const site = siteCheckSchema.parse(JSON.parse(text));
  const notes: string[] = [];
  if (site.findings.length > MAX_FINDINGS) notes.push(`Only the first ${MAX_FINDINGS} of ${site.findings.length} problems are shown.`);
  if (site.notChecked) notes.push(`${site.notChecked} page(s) or link(s) could not be opened in time. Run the check again later.`);
  notes.push("English pages only. The other languages use the same page code.");
  notes.push("Not measured here: Google's own speed score, rankings, and which pages Google has saved. See Search Console for those.");
  return {
    findings: site.findings.slice(0, MAX_FINDINGS).map((item) => ({ area: "page", name: item.path, href: item.path, problem: item.problem, builtIn: false })),
    notes,
    site: { pages: site.opened, links: site.links, bots: site.bots, averageMs: site.averageMs, slowest: site.slowest },
  };
}

/** Only letters and digits, so quotes match whatever the punctuation or spacing. */
const letters = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

function mistakesResult(text: string, content: SiteContent): AiJobResult {
  const { mistakes } = mistakesSchema.parse(JSON.parse(text));
  const findings: CheckFinding[] = [];
  let dropped = 0;
  for (const item of mistakes.slice(0, 60)) {
    const article = content.live.find((live) => live.ref === item.ref);
    const quote = letters(htmlToText(item.quote));
    const whole = article
      ? letters([article.title, article.seoTitle, article.description, article.excerpt, htmlToText(article.html), ...article.faq.flatMap((faq) => [faq.question, faq.answer])].join(" "))
      : "";
    // Claude may misremember a sentence: show only what is really in the article.
    if (!article || quote.length < 3 || !whole.includes(quote)) {
      dropped += 1;
      continue;
    }
    findings.push({
      area: "article",
      name: article.title,
      href: `/blog/${article.slug}`,
      builtIn: article.ref.startsWith("builtin:"),
      problem: htmlToText(item.problem).slice(0, 500),
      quote: htmlToText(item.quote).slice(0, 300),
      fix: htmlToText(item.fix).slice(0, 500),
      source: article.ref,
    });
  }
  const notes = ["Claude can be wrong. Read each point before you change an article."];
  if (dropped) notes.unshift(`${dropped} point(s) were left out because the quoted words are not in the article.`);
  return { findings, notes, read: content.live.length };
}

/** Web addresses are compared without spaces: some services put spaces into them. */
const address = (url: string) => url.replace(/\s+/g, "").replace(/[).,]+$/, "").replace(/\/+$/, "").toLowerCase();

const OWN_HOST = "esimprove.com";
const DISCLOSED = /\b(?:i|we) (?:work|run|own|am|are)\b[^.!?]*esimprove|\bour (?:shop|store|site)\b|\bmy (?:shop|store|site)\b/i;

function hostOf(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "";
}

function promoteResult(text: string, searches: WebSearch[], content: SiteContent): AiJobResult {
  const { replies, pitches } = promoteSchema.parse(JSON.parse(text));
  const isOwn = (url: string) => hostOf(url) === OWN_HOST || hostOf(url).endsWith(`.${OWN_HOST}`);
  const web = searches.map((search) => ({ ...search, pages: search.pages.filter((page) => /^https?:\/\//i.test(page.url) && hostOf(page.url)) }));
  const real = new Map(web.flatMap((search) => search.pages.map((page) => [address(page.url), page.url])));
  const body = (value: string) => htmlToText(value).trim().slice(0, 1_500);
  const used = new Set<string>();
  const known = knownPaths(content);
  const linksWork = (value: string) => (value.match(/https?:\/\/[^\s)<>"']+/g) ?? []).every((url) => isOwn(url) && known.has(new URL(url).pathname.replace(/[.,;:!?]+$/, "").replace(/\/+$/, "") || "/"));
  return {
    // Counted from the search results themselves, not from what Claude says about them.
    visibility: web
      .filter((search) => search.words !== BRAND_SEARCH && search.pages.length)
      .map((search) => {
        const index = search.pages.findIndex((page) => isOwn(page.url));
        return { words: search.words, position: index < 0 ? null : index + 1, others: [...new Set(search.pages.filter((page) => !isOwn(page.url)).map((page) => hostOf(page.url)))].slice(0, 5) };
      }),
    mentions: [...new Map(web.flatMap((search) => search.pages).filter((page) => !isOwn(page.url) && /esimprove/i.test(`${page.title} ${page.url}`)).map((page) => [page.url, { title: page.title.slice(0, 200), url: page.url }])).values()].slice(0, 10),
    replies: replies.slice(0, 10).flatMap((item) => {
      const url = real.get(address(item.url));
      if (!url || isOwn(url) || used.has(url) || !item.reply.trim() || !linksWork(item.reply)) return [];
      used.add(url);
      const reply = body(item.reply);
      // Naming the shop without saying who you are is hidden advertising.
      return [{ url, question: body(item.question).slice(0, 300), reply: /esimprove/i.test(reply) && !DISCLOSED.test(reply) ? `${reply} (I work for ESIMPROVE.)` : reply }];
    }),
    pitches: pitches.slice(0, 5).filter((item) => linksWork(item.text)).map((item) => ({ audience: body(item.audience).slice(0, 200), subject: body(item.subject).slice(0, 120), text: body(item.text) })),
    notes: [
      "Nothing was posted or sent. Read each text, change it to your own words, follow the rules of the website, and post only a few a week.",
      "The search results come from one web search tool. Google, ChatGPT and Perplexity can show something different to each person.",
    ],
  };
}

async function saveAnswer(db: Database, job: AiJob, { text, corrections, checkError, found, searches }: Extract<AgentOutcome, { ok: true }>): Promise<AiJobResult> {
  if (job.type === "site") return siteResult(text);
  const content = await loadSiteContent(db);
  if (job.type === "mistakes") return mistakesResult(text, content);
  if (job.type === "promote") return promoteResult(text, searches ?? [], content);
  if (job.type === "keywords") {
    const real = new Map((found ?? []).filter((url) => /^https?:\/\//i.test(url)).map((url) => [address(url), url]));
    const { keywords } = keywordsSchema.parse(JSON.parse(text));
    const line = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max);
    return {
      keywords: keywords
        .slice(0, 20)
        .map((item) => ({
          keyword: line(item.keyword, 120),
          titleIdea: line(item.titleIdea, 160),
          countrySlug: content.destinations.some((d) => d.slug === item.countrySlug) ? item.countrySlug : "",
          why: INVENTED_NUMBERS.test(item.why) ? "" : line(item.why, 300),
          ...(found ? { sources: [...new Set((item.sources ?? []).flatMap((url) => real.get(address(url)) ?? []))].slice(0, 3) } : {}),
        }))
        .filter((item) => item.keyword),
      notes: [
        found?.length ? `Claude looked at ${found.length} pages from a web search.` : "No web search results were used.",
        "These are ideas, not measured search numbers. Check real searches in Search Console.",
      ],
    };
  }
  const article = articleSchema.parse(JSON.parse(text));
  const source = job.type === "improve" ? content.live.find((item) => item.ref === job.input.source) : undefined;
  if (job.type === "improve" && !source) throw new Error("The old article is no longer published, so the new version was not saved.");
  const notes: string[] = [];
  if (article.research?.keyword.trim() && !job.input.topic && !source) {
    const why = INVENTED_NUMBERS.test(article.research.why) ? "" : htmlToText(article.research.why).slice(0, 300);
    const read = new Map((found ?? []).filter((url) => /^https?:\/\//i.test(url)).map((url) => [address(url), url]));
    const seen = [...new Set(article.research.sources.flatMap((url) => read.get(address(url)) ?? []))].slice(0, 3);
    notes.push(`Topic chosen for the search “${htmlToText(article.research.keyword).slice(0, 120)}”. ${why}`.trim());
    notes.push(seen.length ? `Seen on: ${seen.join(" , ")}` : "The web search gave no page for this topic: it is the agent's own idea.");
  }
  const draft = await saveAgentDraft(db, article, { actorId: job.actorId, countrySlug: job.input.countrySlug, source, content });
  return {
    draftId: draft.id,
    draftTitle: draft.title,
    notes: [...(corrections === null ? ["The self-check could not be done. Read this draft extra carefully.", ...(checkError ? [`Why: ${checkError}`] : [])] : []), ...notes, ...draft.notes],
    corrections: corrections?.slice(0, 15).map((item) => item.slice(0, 300)),
    changes: source ? article.changes.slice(0, 10).map((item) => item.slice(0, 300)) : [],
  };
}

/** The worker's last call: records the cost first, then saves the answer as a draft. */
export async function completeAgentJob(db: Database, jobId: string, outcome: AgentOutcome): Promise<boolean> {
  const job = await recordJobCost(db, jobId, {
    usage: outcome.usage,
    billed: outcome.ok || outcome.billed,
  });
  if (!job) return false;
  if (!outcome.ok) {
    await finishJob(db, jobId, { error: outcome.error });
    return true;
  }
  try {
    await finishJob(db, jobId, { result: await saveAnswer(db, job, outcome) });
  } catch (error) {
    console.error("AI agent answer could not be saved", error instanceof Error ? error.name : "unknown error");
    const readable = error instanceof Error && !(error instanceof z.ZodError) && !(error instanceof SyntaxError) ? error.message : "";
    await finishJob(db, jobId, { error: readable.length > 0 && readable.length < 160 ? readable : "Claude's answer could not be saved. Try again." });
  }
  return true;
}

/** The whole job in one go, for a computer without Netlify's background functions. */
export async function runAgentJobHere(db: Database, jobId: string): Promise<void> {
  const request = await claimAgentRequest(db, jobId);
  if (!request) return;
  await completeAgentJob(db, jobId, await runAgentTask(request, process.env.ANTHROPIC_API_KEY?.trim()));
}
