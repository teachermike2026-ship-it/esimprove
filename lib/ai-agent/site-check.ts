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
  /** Also check robots.txt, crawlers, headings, phone setting, structured data, languages and answer times. */
  full?: boolean;
}

export const siteCheckSchema = z.object({
  findings: z.array(z.object({ path: z.string().max(500), problem: z.string().max(600) })),
  opened: z.number().int().nonnegative(),
  links: z.number().int().nonnegative(),
  notChecked: z.number().int().nonnegative(),
  /** Crawlers of search engines and AI assistants that can open the site. */
  bots: z.array(z.string().max(60)).max(30).optional(),
  averageMs: z.number().int().nonnegative().optional(),
  slowest: z.array(z.object({ path: z.string().max(500), ms: z.number().int().nonnegative() })).max(5).optional(),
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

/** Search engines and AI assistants that should be able to read the shop: name in robots.txt, and who it is. */
const BOTS: [string, string][] = [
  ["Googlebot", "Google"],
  ["Bingbot", "Bing"],
  ["OAI-SearchBot", "ChatGPT search"],
  ["PerplexityBot", "Perplexity"],
  ["Claude-SearchBot", "Claude search"],
  ["Applebot", "Apple"],
];
const SLOW_MS = 4_000;
const LITTLE_TEXT_WORDS = 120;

/** Checks beyond the basics in readPage: headings, phone setting, structured data, share picture, languages, amount of text. */
export function readMore(html: string, path: string): string[] {
  const problems: string[] = [];
  const plain = html.replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ");
  const metas = plain.match(/<meta\b[^>]*>/gi) ?? [];
  if (!metas.some((tag) => attr(tag, "name")?.toLowerCase() === "viewport" && /width=device-width/i.test(attr(tag, "content") ?? ""))) problems.push("The page has no phone setting (viewport).");
  if (!metas.some((tag) => attr(tag, "property")?.toLowerCase() === "og:image" && attr(tag, "content"))) problems.push("The page has no picture for shared links.");
  if (!/<script\b[^>]*application\/ld\+json/i.test(html)) problems.push("The page has no data for Google (structured data).");

  const main = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(plain)?.[1] ?? plain;
  const words = decode(main.replace(/<[^>]+>/g, " ")).split(" ").filter(Boolean).length;
  if (words < LITTLE_TEXT_WORDS) problems.push(`The page has very little text (${words} words).`);
  const levels = [...main.matchAll(/<h([1-4])\b/gi)].map((match) => Number(match[1]));
  if (words >= 300 && !levels.includes(2)) problems.push("The page has no smaller headings (H2).");
  const jump = levels.findIndex((level, index) => index > 0 && level > levels[index - 1]! + 1);
  if (jump > 0) problems.push(`A heading level is skipped (H${levels[jump - 1]} is followed by H${levels[jump]}).`);

  const languages = (plain.match(/<link\b[^>]*>/gi) ?? []).filter((tag) => attr(tag, "hreflang")).length;
  if (!languages && !/^\/blog(\/|$)/.test(path)) problems.push("The page does not tell Google about its other languages (hreflang).");
  return problems;
}

/** True when robots.txt keeps this crawler away from the whole site. */
export function blockedByRobots(robots: string, bot: string): boolean {
  const groups: { agents: string[]; rules: [string, string][] }[] = [];
  let open = false;
  for (const raw of robots.split(/\r?\n/)) {
    const [, field, value] = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(raw) ?? [];
    if (!field) continue;
    const name = field.toLowerCase();
    if (name === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [] });
      open = true;
      groups.at(-1)!.agents.push(value!.trim().toLowerCase());
    } else if (name === "allow" || name === "disallow") {
      open = false;
      groups.at(-1)?.rules.push([name, value!.trim()]);
    }
  }
  const own = groups.filter((group) => group.agents.includes(bot.toLowerCase()));
  const rules = (own.length ? own : groups.filter((group) => group.agents.includes("*"))).flatMap((group) => group.rules);
  const has = (name: string) => rules.some(([kind, value]) => kind === name && (value === "/" || value === "/*"));
  return has("disallow") && !has("allow");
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

  const times: { path: string; ms: number }[] = [];

  /** The answer, or null when the page could not be reached or the time is over. */
  const open = async (path: string, agent = "ESIMPROVE-seo-check"): Promise<Response | null> => {
    if (Date.now() > end) return null;
    try {
      const response = await load(new URL(path, task.base), {
        redirect: "manual",
        signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
        headers: { "user-agent": agent },
      });
      if (response.status < 500 && response.status !== 429) return response;
      await response.body?.cancel();
      return null;
    } catch {
      return null;
    }
  };

  /** robots.txt, the sitemap, the secure address, and a visit with the name of each crawler. */
  const checkAccess = async (): Promise<string[]> => {
    const robotsAnswer = await open("/robots.txt");
    const robots = robotsAnswer?.status === 200 ? await robotsAnswer.text() : "";
    if (robotsAnswer && !robots) findings.push({ path: "/robots.txt", problem: "The file robots.txt does not open." });
    if (robots && !/^\s*sitemap\s*:/im.test(robots)) findings.push({ path: "/robots.txt", problem: "robots.txt does not name the sitemap." });
    const sitemap = await open("/sitemap.xml");
    if (sitemap && sitemap.status !== 200) findings.push({ path: "/sitemap.xml", problem: "The sitemap does not open." });
    await sitemap?.body?.cancel();

    if (task.base.startsWith("https://")) {
      const plain = await open(task.base.replace(/^https/, "http"));
      if (plain && !(plain.status >= 300 && plain.status < 400 && plain.headers.get("location")?.startsWith("https://"))) {
        findings.push({ path: "/", problem: "The address with http:// does not send visitors to the secure https:// address." });
      }
      await plain?.body?.cancel();
    }

    const welcome: string[] = [];
    await inTurns(BOTS, async ([bot, who]) => {
      if (blockedByRobots(robots, bot)) {
        findings.push({ path: "/robots.txt", problem: `robots.txt keeps ${who} (${bot}) away.` });
        return;
      }
      const answer = await open("/", `Mozilla/5.0 (compatible; ${bot}/1.0)`);
      await answer?.body?.cancel();
      if (!answer) notChecked += 1;
      else if (answer.status >= 400) findings.push({ path: "/", problem: `A visit with the name of ${who} (${bot}) is refused (error ${answer.status}).` });
      else welcome.push(who);
    });
    return welcome;
  };
  const bots = task.full ? await checkAccess() : undefined;

  await inTurns(task.paths, async (path) => {
    const asked = Date.now();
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
    const ms = Date.now() - asked;
    times.push({ path, ms });
    const facts = readPage(html, path, task.base);
    if (task.full) facts.problems.push(...readMore(html, path));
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

  if (!task.full) return { findings, opened, links, notChecked };

  // One slow answer can be chance (the site was just waking up), so slow pages are opened a second time.
  for (const item of times.filter((entry) => entry.ms > SLOW_MS).slice(0, 10)) {
    const asked = Date.now();
    const again = await open(item.path);
    if (!again) continue;
    await again.text().catch(() => "");
    item.ms = Math.min(item.ms, Date.now() - asked);
    if (item.ms > SLOW_MS) findings.push({ path: item.path, problem: `The page is slow: it took ${(item.ms / 1000).toFixed(1)} seconds or more to arrive, twice.` });
  }
  return {
    findings,
    opened,
    links,
    notChecked,
    bots,
    averageMs: times.length ? Math.round(times.reduce((sum, item) => sum + item.ms, 0) / times.length) : 0,
    slowest: times.sort((a, b) => b.ms - a.ms).slice(0, 5),
  };
}
