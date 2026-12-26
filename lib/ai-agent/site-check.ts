/**
 * "Check the whole website": opens every page a visitor (and Google) can find
 * and looks at its SEO basics. Plain code, no Claude call, so it is free.
 *
 * Runs in the Netlify background function, so it must not import app code (`@/…`).
 */
import { z } from "zod";

export interface SiteCheckTask {
  output: "site";
  base: string;
  paths: string[];
}

export const siteCheckSchema = z.object({
  findings: z.array(z.object({ path: z.string().max(500), problem: z.string().max(600) })),
  opened: z.number().int().nonnegative(),
  links: z.number().int().nonnegative(),
  notChecked: z.number().int().nonnegative(),
});
export type SiteCheckAnswer = z.infer<typeof siteCheckSchema>;

/** Gentle on the shop: customers use the same server. */
const AT_ONCE = 5;
const PAGE_TIMEOUT_MS = 20_000;
/** A background function has 15 minutes; leave time to save the result. */
const TOTAL_MS = 11 * 60 * 1000;
const MAX_EXTRA_LINKS = 80;
/** Not pages for Google, or only useful after signing in. */
const SKIP_LINK = /^\/(?:_next|api|admin|account|cart|checkout|login|register|logout|order|\.netlify)(?:\/|$)|\.[a-z0-9]{2,5}$/i;
const PLAN_LINK = /^\/plans\/./;

const decode = (value: string) =>
  value
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

function attr(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return match ? decode(match[1] ?? match[2] ?? "") : null;
}

const normal = (path: string) => path.split(/[?#]/)[0]!.replace(/\/+$/, "") || "/";

export interface PageFacts {
  title: string;
  description: string;
  problems: string[];
  links: string[];
}

/** The SEO basics of one page's HTML. */
export function readPage(html: string, path: string, base: string): PageFacts {
  const problems: string[] = [];
  const withoutCode = html.replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ");
  const metas = withoutCode.match(/<meta\b[^>]*>/gi) ?? [];
  const meta = (name: string) => metas.find((tag) => attr(tag, "name")?.toLowerCase() === name);

  const title = decode(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(withoutCode)?.[1] ?? "");
  if (!title) problems.push("The page has no title.");
  else if (title.length > 70) problems.push(`The title is too long (${title.length} characters). Google cuts it at about 60.`);

  const description = attr(meta("description") ?? "", "content") ?? "";
  if (!description) problems.push("The page has no meta description.");
  else if (description.length > 170) problems.push(`The meta description is too long (${description.length} characters). Aim for about 155.`);
  else if (description.length < 50) problems.push(`The meta description is very short (${description.length} characters).`);

  const headings = withoutCode.match(/<h1\b/gi)?.length ?? 0;
  if (headings !== 1) problems.push(headings ? `The page has ${headings} main headings (H1). It should have one.` : "The page has no main heading (H1).");

  if (/noindex/i.test(attr(meta("robots") ?? "", "content") ?? "")) problems.push("The page is in the sitemap but tells Google not to show it (noindex).");

  const canonicalTag = (withoutCode.match(/<link\b[^>]*>/gi) ?? []).find((tag) => attr(tag, "rel")?.toLowerCase() === "canonical");
  const canonical = canonicalTag ? attr(canonicalTag, "href") : null;
  if (!canonical) problems.push("The page has no canonical address.");
  else {
    const url = URL.canParse(canonical, base) ? new URL(canonical, base) : null;
    if (!url || url.host !== new URL(base).host || normal(url.pathname) !== normal(path)) {
      problems.push(`The canonical address points to another page (${canonical.slice(0, 200)}).`);
    }
  }

  const noAlt = (withoutCode.match(/<img\b[^>]*>/gi) ?? []).filter((tag) => attr(tag, "alt") === null && !/\salt(?=[\s/>])/i.test(tag)).length;
  if (noAlt) problems.push(`${noAlt} picture(s) have no description (alt text).`);

  for (const block of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      JSON.parse(block[1]!);
    } catch {
      problems.push("The data for Google (structured data) is broken.");
      break;
    }
  }

  const links = new Set<string>();
  for (const tag of withoutCode.match(/<a\b[^>]*>/gi) ?? []) {
    const href = attr(tag, "href");
    if (!href || !URL.canParse(href, base)) continue;
    const url = new URL(href, base);
    if (url.origin === new URL(base).origin && !SKIP_LINK.test(url.pathname)) links.add(normal(url.pathname));
  }
  return { title, description, problems, links: [...links] };
}

async function inTurns<T>(items: T[], work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}

export async function checkSite(task: SiteCheckTask, options: { fetch?: typeof fetch; totalMs?: number } = {}): Promise<SiteCheckAnswer> {
  const load = options.fetch ?? fetch;
  const end = Date.now() + (options.totalMs ?? TOTAL_MS);
  const findings: SiteCheckAnswer["findings"] = [];
  const pages = new Map<string, PageFacts>();
  const linkedFrom = new Map<string, string>();
  const visited = new Set(task.paths.map(normal));
  let opened = 0;
  let notChecked = 0;

  /** The answer, or null when the page could not be reached or the time is over. */
  const open = async (path: string): Promise<Response | null> => {
    if (Date.now() > end) return null;
    try {
      const response = await load(new URL(path, task.base), {
        redirect: "manual",
        signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
        headers: { "user-agent": "ESIMPROVE-seo-check" },
      });
      if (response.status < 500 && response.status !== 429) return response;
      await response.body?.cancel();
      return null;
    } catch {
      return null;
    }
  };

  await inTurns(task.paths, async (path) => {
    const response = await open(path);
    if (!response) {
      notChecked += 1;
      return;
    }
    opened += 1;
    if (response.status !== 200) {
      await response.body?.cancel();
      findings.push({ path, problem: response.status >= 400 ? `The page is in the sitemap but does not open (error ${response.status}).` : "The page is in the sitemap but sends visitors to another address." });
      return;
    }
    let html: string;
    try {
      html = await response.text();
    } catch {
      opened -= 1;
      notChecked += 1;
      return;
    }
    const facts = readPage(html, path, task.base);
    pages.set(path, facts);
    for (const problem of facts.problems) findings.push({ path, problem });
    for (const link of facts.links) if (!visited.has(link) && !linkedFrom.has(link)) linkedFrom.set(link, path);
  });

  for (const [name, read] of [["title", (page: PageFacts) => page.title], ["meta description", (page: PageFacts) => page.description]] as const) {
    const first = new Map<string, string>();
    for (const [path, page] of pages) {
      const value = read(page).toLowerCase();
      if (!value) continue;
      const other = first.get(value);
      if (other) findings.push({ path, problem: `Same ${name} as ${other}.` });
      else first.set(value, path);
    }
  }

  // Links to pages that are not in the sitemap. There are thousands of plan pages: a few are enough.
  const others = [...linkedFrom.keys()].sort((a, b) => Number(PLAN_LINK.test(a)) - Number(PLAN_LINK.test(b))).slice(0, MAX_EXTRA_LINKS);
  let links = 0;
  await inTurns(others, async (path) => {
    const response = await open(path);
    if (!response) {
      notChecked += 1;
      return;
    }
    await response.body?.cancel();
    links += 1;
    if (response.status >= 400) findings.push({ path: linkedFrom.get(path)!, problem: `Broken link: ${path} (page not found).` });
  });

  return { findings, opened, links, notChecked };
}
