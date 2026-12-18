#!/usr/bin/env node
/**
 * Read-only SEO checker used by the /seo-check-articles and /seo-audit-page
 * commands (.claude/commands). It only sends GET/HEAD requests to the site
 * you name; it never logs in, posts, or changes anything.
 *
 *   node scripts/seo/check.mjs articles [--site https://esimprove.com]
 *   node scripts/seo/check.mjs page https://esimprove.com/destinations/japan
 *
 * Output: a Markdown report on stdout. Needs Node 18+ (built-in fetch).
 */
const args = process.argv.slice(2);
const mode = args[0];
const siteArg = args.indexOf("--site");
const SITE = (siteArg >= 0 ? args[siteArg + 1] : "https://esimprove.com").replace(/\/+$/, "");
const UA = "esimprove-seo-check/1.0 (+site owner audit)";
const TIMEOUT = 15_000;

async function get(url, method = "GET") {
  try {
    const res = await fetch(url, { method, redirect: "manual", headers: { "user-agent": UA }, signal: AbortSignal.timeout(TIMEOUT) });
    const body = method === "GET" ? await res.text() : "";
    return { status: res.status, location: res.headers.get("location"), body };
  } catch (error) {
    return { status: 0, location: null, body: "", error: error?.name ?? "error" };
  }
}

/** Follows up to 5 redirects; returns the final status. */
async function finalStatus(url) {
  let current = url;
  for (let i = 0; i < 5; i += 1) {
    let r = await get(current, "HEAD");
    if (r.status === 405 || r.status === 0) r = await get(current, "GET");
    if (r.status >= 300 && r.status < 400 && r.location) {
      current = new URL(r.location, current).href;
      continue;
    }
    return { status: r.status, url: current };
  }
  return { status: 310, url: current };
}

const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const strip = (s) => decode(s.replace(/<[^>]+>/g, " "));

function analyse(url, html) {
  const head = html.split("</head>")[0] ?? "";
  const title = decode(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const meta = decode(head.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i)?.[1] ?? "");
  const canonical = head.match(/<link[^>]+rel="canonical"[^>]+href="([^"]*)"/i)?.[1] ?? "";
  const robots = head.match(/<meta[^>]+name="robots"[^>]+content="([^"]*)"/i)?.[1] ?? "";
  const hreflang = [...head.matchAll(/<link[^>]+hrefLang="([^"]+)"[^>]+href="([^"]+)"/gi)].map((m) => `${m[1]}`);
  const main = html.match(/<main[\s\S]*<\/main>/i)?.[0] ?? html;
  const h1s = [...main.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => strip(m[1]));
  const schemaTypes = [...html.matchAll(/"@type":"([A-Za-z]+)"/g)].map((m) => m[1]);
  const empty = [...main.matchAll(/<(p|h2|h3|li|td|figcaption)[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/\1>/gi)].map((m) => m[1]);
  const words = strip(main.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "")).split(" ").filter(Boolean).length;
  const imgs = [...main.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const noAlt = imgs.filter((tag) => !/\balt=/i.test(tag)).length;
  const emptyAlt = imgs.filter((tag) => /\balt=""/i.test(tag)).length;
  const links = [...new Set([...main.matchAll(/<a\b[^>]*href="([^"#]+)"/gi)].map((m) => m[1]))]
    .filter((href) => !/^(mailto:|tel:|javascript:)/i.test(href))
    .map((href) => new URL(decode(href), url).href);
  return { title, meta, canonical, robots, hreflang, h1s, schemaTypes, empty, words, imgs: imgs.length, noAlt, emptyAlt, links };
}

async function checkLinks(links, limit = 40) {
  const broken = [];
  const queue = links.slice(0, limit);
  const workers = Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const link = queue.shift();
      const { status } = await finalStatus(link);
      if (status === 0 || status >= 400) broken.push(`${link} (${status || "no answer"})`);
    }
  });
  await Promise.all(workers);
  return { broken, checked: Math.min(links.length, limit), total: links.length };
}

const isArticle = (u) => /\/blog\/(?!category\/|tag\/)[^/?#]+\/?$/.test(new URL(u).pathname) && !/\/blog\/?$/.test(new URL(u).pathname);

async function sitemapUrls() {
  const r = await get(`${SITE}/sitemap.xml`);
  return [...r.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => decode(m[1]));
}

async function blogListUrls() {
  const found = new Set();
  for (let page = 1; page <= 20; page += 1) {
    const r = await get(`${SITE}/blog${page > 1 ? `?page=${page}` : ""}`);
    if (r.status !== 200) break;
    const before = found.size;
    for (const m of r.body.matchAll(/href="(\/blog\/[^"?#]+)"/g)) {
      const abs = `${SITE}${m[1]}`;
      if (isArticle(abs)) found.add(abs);
    }
    if (found.size === before) break;
  }
  return [...found];
}

const cell = (v) => String(v).replace(/\|/g, "/").replace(/\n/g, " ");

async function articles() {
  const sitemap = await sitemapUrls();
  const inSitemap = new Set(sitemap.map((u) => u.replace(/\/+$/, "")));
  const urls = [...new Set([...sitemap.filter(isArticle), ...(await blogListUrls())])];
  console.log(`# Article check — ${SITE}\n\n${urls.length} articles (from sitemap.xml and the /blog list). Checked ${new Date().toISOString().slice(0, 10)}.\n`);
  console.log("| Article | Status | Title (len) | H1 | Meta (len) | FAQ schema | Article schema | Empty boxes | Broken links | Country link | In sitemap | Words |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|---|");
  const problems = [];
  for (const url of urls) {
    const page = await get(url);
    if (page.status !== 200) {
      console.log(`| ${cell(new URL(url).pathname)} | ${page.status || "no answer"} | | | | | | | | | ${inSitemap.has(url.replace(/\/+$/, "")) ? "yes" : "NO"} | |`);
      problems.push(`${url}: HTTP ${page.status || "no answer"}`);
      continue;
    }
    const a = analyse(url, page.body);
    // A language copy that points elsewhere (noindex + other canonical) is not a separate article.
    if (/noindex/i.test(a.robots) && a.canonical && a.canonical.replace(/\/+$/, "") !== url.replace(/\/+$/, "")) continue;
    const internal = a.links.filter((l) => l.startsWith(SITE));
    const links = await checkLinks(internal);
    const country = internal.some((l) => /\/destinations\/[^/]+/.test(new URL(l).pathname));
    const row = {
      title: `${a.title.length}${a.title.length > 60 ? " (long)" : a.title.length < 30 ? " (short)" : ""}`,
      h1: a.h1s.length === 1 ? "1 ✓" : `${a.h1s.length} ✗`,
      meta: a.meta ? `${a.meta.length}${a.meta.length > 160 ? " (long)" : a.meta.length < 70 ? " (short)" : ""}` : "MISSING",
      faq: a.schemaTypes.includes("FAQPage") ? "yes" : "no",
      art: a.schemaTypes.some((t) => /Article|BlogPosting/.test(t)) ? "yes" : "no",
      empty: a.empty.length ? `${a.empty.length} (${[...new Set(a.empty)].join(", ")})` : "0",
      broken: links.broken.length ? `${links.broken.length}` : `0/${links.checked}`,
      country: country ? "yes" : "NO",
      sitemap: inSitemap.has(url.replace(/\/+$/, "")) ? "yes" : "NO",
    };
    console.log(`| ${cell(new URL(url).pathname)} | 200 | ${row.title} | ${row.h1} | ${row.meta} | ${row.faq} | ${row.art} | ${row.empty} | ${row.broken} | ${row.country} | ${row.sitemap} | ${a.words} |`);
    for (const b of links.broken) problems.push(`${new URL(url).pathname}: broken link ${b}`);
    if (a.h1s.length !== 1) problems.push(`${new URL(url).pathname}: ${a.h1s.length} H1 headings`);
  }
  if (problems.length) console.log(`\n## Details\n\n${problems.map((p) => `- ${p}`).join("\n")}`);
}

async function page(url) {
  const r = await get(url);
  console.log(`# Page check — ${url}\n\nHTTP ${r.status || "no answer"}${r.location ? ` → ${r.location}` : ""}\n`);
  if (r.status !== 200) return;
  const a = analyse(url, r.body);
  const links = await checkLinks(a.links.filter((l) => l.startsWith(new URL(url).origin)), 60);
  const rows = [
    ["Title", `${a.title} (${a.title.length} chars)`],
    ["Meta description", a.meta ? `${a.meta} (${a.meta.length} chars)` : "MISSING"],
    ["H1", a.h1s.length ? a.h1s.map((h) => `“${h}”`).join(" + ") : "MISSING"],
    ["Canonical", a.canonical || "MISSING"],
    ["Robots", a.robots || "(none: indexable)"],
    ["hreflang", a.hreflang.join(", ") || "none"],
    ["Schema types", [...new Set(a.schemaTypes)].join(", ") || "none"],
    ["Words in main content", a.words],
    ["Images / no alt attribute / alt=\"\" (decorative)", `${a.imgs} / ${a.noAlt} / ${a.emptyAlt}`],
    ["Empty boxes", a.empty.length ? [...new Set(a.empty)].join(", ") : "none"],
    ["Internal links checked", `${links.checked} of ${links.total}, broken: ${links.broken.length}`],
  ];
  console.log("| Check | Result |\n|---|---|");
  for (const [k, v] of rows) console.log(`| ${k} | ${cell(v)} |`);
  if (links.broken.length) console.log(`\n## Broken links\n\n${links.broken.map((b) => `- ${b}`).join("\n")}`);
}

if (mode === "articles") await articles();
else if (mode === "page" && args[1]) await page(args[1]);
else {
  console.error("Usage: node scripts/seo/check.mjs articles [--site URL] | page <url>");
  process.exitCode = 1;
}
