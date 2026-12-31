/** The full website check (crawlers, headings, speed …) and the job that helps the shop to be found elsewhere. */
import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import type { DatabaseHandle } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { createSession } from "@/lib/auth/session";
import { loadSiteContent } from "@/lib/ai-agent/content";
import { getJob } from "@/lib/ai-agent/jobs";
import { claimAgentRequest, completeAgentJob, startAgentJob } from "@/lib/ai-agent/run";
import { blockedByRobots, readMore, checkSite } from "@/lib/ai-agent/site-check";
import { makeTestDb } from "./helpers/db";

const state = vi.hoisted(() => ({ token: null as string | null, db: null as unknown }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name.endsWith("_session") && state.token ? { name, value: state.token } : undefined), set: () => undefined, delete: () => undefined }),
  headers: async () => new Headers({ "user-agent": "vitest" }),
}));
vi.mock("next/navigation", async (original) => ({ ...(await original<typeof import("next/navigation")>()), useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/lib/db/client", async (original) => ({ ...(await original<typeof import("@/lib/db/client")>()), getDb: async () => state.db }));

const words = (count: number) => "word ".repeat(count);
const HEAD = `<title>A good title for this page | Esimprove</title><meta name="description" content="${"d".repeat(120)}"><meta name="viewport" content="width=device-width, initial-scale=1"><meta property="og:image" content="/x.png"><link rel="alternate" hreflang="fr" href="/fr"><script type="application/ld+json">{"@type":"WebPage"}</script>`;
const GOOD = `<html lang="en"><head>${HEAD}<link rel="canonical" href="https://shop.example/"></head><body><main><h1>One</h1><p>${words(400)}</p><h2>Two</h2><h3>Three</h3></main></body></html>`;

describe("the full website check", () => {
  it("finds nothing more on a good page and names what a bad page misses", () => {
    expect(readMore(GOOD, "/")).toEqual([]);
    const bad = readMore(`<html><body><main><h1>One</h1><h3>Three</h3>${words(20)}</main></body></html>`, "/plans").join("\n");
    for (const part of ["viewport", "shared links", "structured data", "very little text", "H1 is followed by H3", "hreflang"]) expect(bad).toContain(part);
    expect(readMore(`<main><h1>One</h1>${words(400)}</main>`, "/blog/x").join("\n")).not.toContain("hreflang");
    expect(readMore(`<main><h1>One</h1>${words(400)}</main>`, "/blog/x").join("\n")).toContain("no smaller headings");
  });

  it("reads robots.txt like a crawler", () => {
    const robots = "User-agent: *\nDisallow: /admin\n\nUser-agent: PerplexityBot\nUser-agent: Bingbot\nDisallow: / # all\n";
    expect(blockedByRobots(robots, "PerplexityBot")).toBe(true);
    expect(blockedByRobots(robots, "Bingbot")).toBe(true);
    expect(blockedByRobots(robots, "Googlebot")).toBe(false);
    expect(blockedByRobots("User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nAllow: /", "Googlebot")).toBe(false);
    expect(blockedByRobots("", "Googlebot")).toBe(false);
  });

  it("says which crawlers can enter and reports refused visits and a missing secure redirect", async () => {
    const load = (async (input: URL | string, init?: RequestInit) => {
      const url = new URL(String(input));
      const agent = new Headers(init?.headers).get("user-agent") ?? "";
      if (url.pathname === "/robots.txt") return new Response("User-agent: *\nAllow: /\n\nUser-agent: Bingbot\nDisallow: /\n");
      if (agent.includes("PerplexityBot")) return new Response("no", { status: 403 });
      return new Response(GOOD, { headers: { "content-type": "text/html" } });
    }) as typeof fetch;
    const result = await checkSite({ output: "site", base: "https://shop.example", paths: ["/"], full: true }, { fetch: load });
    const text = result.findings.map((item) => item.problem).join("\n");
    expect(text).toContain("does not name the sitemap");
    expect(text).toContain("keeps Bing (Bingbot) away");
    expect(text).toContain("Perplexity (PerplexityBot) is refused (error 403)");
    expect(text).toContain("does not send visitors to the secure");
    expect(result.bots).toEqual(expect.arrayContaining(["Google", "ChatGPT search", "Apple"]));
    expect(result.bots).not.toContain("Bing");
    expect(result.slowest).toHaveLength(1);
  });
});

describe("the job Get found on other websites", () => {
  let handle: DatabaseHandle;
  let adminId = "";
  beforeAll(async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    handle = await makeTestDb();
    state.db = handle.db;
    adminId = (await handle.db.select({ id: users.id }).from(users).where(eq(users.email, "admin@demo.local")))[0]!.id;
    state.token = (await createSession(handle.db, adminId, { ttlMinutes: 60 })).token;
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await handle.close();
  });

  it("shows only real pages and links, says who writes, and counts the place in the results itself", async () => {
    const started = await startAgentJob(handle.db, { type: "promote", actorId: adminId, input: { topic: "Japan" } }, async () => undefined);
    if (!started.ok) throw new Error(started.error);
    const request = await claimAgentRequest(handle.db, started.job.id);
    expect(JSON.stringify(request)).toContain("best eSIM for Japan travel");
    const slug = (await loadSiteContent(handle.db)).live[0]!.slug;
    const forum = "https://www.forum.example/q";
    await completeAgentJob(handle.db, started.job.id, {
      ok: true,
      text: JSON.stringify({
        replies: [
          { url: forum, question: "Which eSIM?", reply: "Check the network first. ESIMPROVE lists it." },
          { url: "https://invented.example/q", question: "Invented?", reply: "Text" },
        ],
        pitches: [
          { audience: "Travel blogs", subject: "A guide", text: `Read https://esimprove.com/blog/${slug}.` },
          { audience: "Others", subject: "Broken", text: "Read https://esimprove.com/blog/not-there" },
        ],
      }),
      usage: { inputTokens: 1000, outputTokens: 1000, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: 0, webSearches: 5 },
      found: [forum],
      searches: [
        { words: "best eSIM for Japan travel", pages: [{ title: "Forum", url: forum }, { title: "Shop", url: "https://esimprove.com/destinations/japan" }] },
        { words: "travel eSIM recommendations forum question", pages: [{ title: "Forum", url: forum }] },
        { words: "ESIMPROVE eSIM", pages: [{ title: "Shop", url: "https://esimprove.com/" }, { title: "ESIMPROVE review", url: "https://reviews.example/e" }] },
      ],
    });
    const job = (await getJob(handle.db, started.job.id))!;
    expect(job.status).toBe("done");
    expect(job.result!.visibility!.map((item) => item.position)).toEqual([2, null]);
    expect(job.result!.mentions).toEqual([{ title: "ESIMPROVE review", url: "https://reviews.example/e" }]);
    expect(job.result!.replies).toHaveLength(1);
    expect(job.result!.replies![0]!.reply).toContain("I work for ESIMPROVE");
    expect(job.result!.pitches!.map((item) => item.subject)).toEqual(["A guide"]);

    const { default: Page } = await import("@/app/admin/ai-agent/page");
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));
    for (const part of ["Get found on other websites", "yes, number 2", "not found", "Answers you can post (1)", "Messages to other websites (1)", "Nothing was posted or sent"]) expect(html).toContain(part);
    if (process.env.PAGE_OUT) writeFileSync(process.env.PAGE_OUT, html);
  });
});
