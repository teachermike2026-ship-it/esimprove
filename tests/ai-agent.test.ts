/** Admin > AI Agent. Claude is always a stand-in here: no test contacts the real service. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, like, or } from "drizzle-orm";
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import type { DatabaseHandle } from "@/lib/db/client";
import { blogArticles, blogCategories, systemSettings, users } from "@/lib/db/schema";
import { createSession } from "@/lib/auth/session";
import { askClaude, costMicroUsd, maxCostMicroUsd, type AgentArticle, type AgentOutcome, type AgentRequest } from "@/lib/ai-agent/claude";
import { checkContent } from "@/lib/ai-agent/check";
import { loadSiteContent } from "@/lib/ai-agent/content";
import { getRevision, keepAllowedLinks } from "@/lib/ai-agent/drafts";
import { claimJob, createJob, getAgentOverview, getJob, JOB_STALE_MS, recordJobCost, updateSettings } from "@/lib/ai-agent/jobs";
import { claimAgentRequest, completeAgentJob, MISSING_KEY_ERROR, startAgentJob, startDailyDraft } from "@/lib/ai-agent/run";
import { getPublishedArticleBySlug } from "@/lib/blog";
import { loadBlogMeta } from "@/lib/blog-meta";
import { listAllBlogCards } from "@/lib/travel-guides/listing";
import { publishedOverrides } from "@/lib/blog-overrides";
import { buildSitemap } from "@/lib/sitemap";
import { makeTestDb } from "./helpers/db";

const FAKE_KEY = "test-key-that-must-stay-on-the-server";
const mockState = vi.hoisted(() => ({ token: null as string | null, db: null as unknown }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name.endsWith("_session") && mockState.token ? { name, value: mockState.token } : undefined),
    set: () => undefined,
    delete: () => undefined,
  }),
  headers: async () => new Headers({ "user-agent": "vitest" }),
}));
vi.mock("next/cache", async (original) => ({ ...(await original<typeof import("next/cache")>()), revalidatePath: () => undefined }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined }),
}));
vi.mock("@/lib/db/client", async (original) => ({
  ...(await original<typeof import("@/lib/db/client")>()),
  getDb: async () => mockState.db,
}));

let handle: DatabaseHandle;
let adminId = "";
let country = "";
const db = () => handle.db;

const usage = { inputTokens: 10_000, outputTokens: 5_000, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: 0 };
const COST = 140_000; // 10,000 × $4 + 5,000 × $20 per million = $0.14

function article(overrides: Partial<AgentArticle> = {}): AgentArticle {
  return {
    title: "How to stay online on a short trip",
    slug: "stay-online-short-trip",
    excerpt: "A short guide.",
    seoTitle: "Stay online on a short trip",
    metaDescription: "What to check before a short trip.",
    countrySlug: "",
    bodyHtml: `<h1>Big</h1><p>Check your phone first. <a href="/compatibility">Phones</a> <a href="/no-such-page">bad</a> <a href="https://example.org/x">outside</a></p><script>alert(1)</script><h2>Data</h2><p>${"word ".repeat(700)}</p>`,
    faq: [{ question: "Do I keep WhatsApp?", answer: "Yes, your number stays." }],
    changes: ["Shorter start."],
    ...overrides,
  };
}
const answer = (value: unknown): AgentOutcome => ({ ok: true, text: JSON.stringify(value), usage });
const noDispatch = async () => undefined;

async function run(type: "write" | "improve" | "keywords", input: object, outcome: AgentOutcome) {
  const started = await startAgentJob(db(), { type, actorId: adminId, input }, noDispatch);
  if (!started.ok) throw new Error(started.error);
  expect(await claimAgentRequest(db(), started.job.id)).not.toBeNull();
  expect(await completeAgentJob(db(), started.job.id, outcome)).toBe(true);
  return (await getJob(db(), started.job.id))!;
}
const row = async (id: string) => (await db().select().from(blogArticles).where(eq(blogArticles.id, id)))[0]!;
function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeAll(async () => {
  handle = await makeTestDb();
  mockState.db = handle.db;
  adminId = (await db().select({ id: users.id }).from(users).where(eq(users.email, "admin@demo.local")))[0]!.id;
  mockState.token = (await createSession(db(), adminId, { ttlMinutes: 60 })).token;
  country = (await loadSiteContent(db())).destinations[0]!.slug;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await handle.close();
});
beforeEach(async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
  await db().delete(systemSettings).where(or(like(systemSettings.key, "ai-agent-%"), like(systemSettings.key, "blog-override:%")));
  await db().delete(blogArticles).where(like(blogArticles.id, "art_%"));
});

const REQUEST: AgentRequest = { output: "article", system: "s", user: "u", maxTokens: 1_000 };

/** A stand-in for Claude's streaming answer. */
function claudeStream(text: string, stopReason: string) {
  const events = [
    { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 50 } },
    { type: "message_stop" },
  ];
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });
}

describe("talking to Claude", () => {
  it("returns the text and the tokens, and sends the key only as a header", async () => {
    let sent: { url: string; init: RequestInit } | null = null;
    const outcome = await askClaude(REQUEST, {
      apiKey: FAKE_KEY,
      fetch: async (url, init) => {
        sent = { url: String(url), init: init! };
        return claudeStream('{"a":1}', "end_turn");
      },
    });
    expect(outcome).toMatchObject({ ok: true, text: '{"a":1}', usage: { inputTokens: 100, outputTokens: 50 } });
    expect(new Headers(sent!.init.headers).get("authorization")).toBe(`Bearer ${FAKE_KEY}`);
    expect(String(sent!.init.body)).not.toContain(FAKE_KEY);
    expect(JSON.parse(String(sent!.init.body))).toMatchObject({ model: "claude-opus-5-6", output_config: { format: { type: "json_schema" } } });
  });

  it("still knows the cost when the answer was cut off or refused", async () => {
    for (const reason of ["max_tokens", "refusal", "schema_enforcement_failed"]) {
      const outcome = await askClaude(REQUEST, { apiKey: FAKE_KEY, fetch: async () => claudeStream('{"title":"ha', reason) });
      expect(outcome).toMatchObject({ ok: false, billed: true, usage: { inputTokens: 100, outputTokens: 50 } });
    }
  });

  it("asks once, explains a wrong key, and never repeats the key", async () => {
    let calls = 0;
    const reply = (status: number) => async () => {
      calls += 1;
      return new Response(JSON.stringify({ type: "error", error: { type: "x", message: `bad ${FAKE_KEY}` } }), { status, headers: { "content-type": "application/json" } });
    };
    const wrong = await askClaude(REQUEST, { apiKey: FAKE_KEY, fetch: reply(401) });
    expect(wrong).toMatchObject({ ok: false, billed: false, usage: null });
    expect(JSON.stringify(wrong)).toContain("ANTHROPIC_API_KEY");
    expect(JSON.stringify(wrong)).not.toContain(FAKE_KEY);
    await askClaude(REQUEST, { apiKey: FAKE_KEY, fetch: reply(529) });
    expect(calls).toBe(2);
    const broken = await askClaude(REQUEST, { apiKey: FAKE_KEY, fetch: async () => Promise.reject(new Error("offline")) });
    expect(broken).toMatchObject({ ok: false, billed: true });
  });

  it("counts cost from tokens and never reserves less than a job can cost", () => {
    expect(costMicroUsd(usage)).toBe(COST);
    expect(maxCostMicroUsd({ ...REQUEST, user: "é".repeat(1_000) })).toBeGreaterThanOrEqual(2_000 * 4 + 1_000 * 20);
  });
});

describe("cost and monthly limit", () => {
  const job = (reserveMicroUsd: number) => ({ type: "write" as const, actorId: adminId, input: {}, reserveMicroUsd });

  it("two jobs started together cannot both use the last dollars", async () => {
    await updateSettings(db(), { monthlyLimitUsd: 1, dailyEnabled: false, actorId: adminId });
    const results = await Promise.all([createJob(db(), job(700_000)), createJob(db(), job(700_000))]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it("stops every job, also the free check, when the limit is reached", async () => {
    await updateSettings(db(), { monthlyLimitUsd: 0.6, dailyEnabled: false, actorId: adminId });
    const started = await createJob(db(), job(600_000));
    if (!started.ok) throw new Error(started.error);
    await claimJob(db(), started.job.id);
    await recordJobCost(db(), started.job.id, { usage: null, billed: true });
    expect((await getAgentOverview(db())).limitReached).toBe(true);
    for (const type of ["write", "check", "keywords"] as const) {
      const result = await startAgentJob(db(), { type, actorId: adminId, input: {} }, noDispatch);
      expect(result).toMatchObject({ ok: false });
      expect(JSON.stringify(result)).toContain("Stopped");
    }
  });

  it("counts only this month", async () => {
    await updateSettings(db(), { monthlyLimitUsd: 1, dailyEnabled: false, actorId: adminId });
    await createJob(db(), job(900_000), new Date(Date.now() - 45 * 86_400_000));
    expect((await createJob(db(), job(900_000))).ok).toBe(true);
  });

  it("a job runs once, and its cost is saved even when the answer is unusable", async () => {
    const started = await startAgentJob(db(), { type: "write", actorId: adminId, input: {} }, noDispatch);
    if (!started.ok) throw new Error(started.error);
    expect(await claimAgentRequest(db(), started.job.id)).not.toBeNull();
    expect(await claimAgentRequest(db(), started.job.id)).toBeNull();
    expect(await completeAgentJob(db(), started.job.id, { ok: true, text: "not json", usage })).toBe(true);
    expect(await completeAgentJob(db(), started.job.id, answer(article()))).toBe(false);
    expect(await getJob(db(), started.job.id)).toMatchObject({ status: "failed", costMicroUsd: COST });
    expect((await getAgentOverview(db())).spentMicroUsd).toBe(COST);
  });

  it("a worker that died is ended and its maximum cost stays counted", async () => {
    const started = await createJob(db(), job(500_000));
    if (!started.ok) throw new Error(started.error);
    await claimJob(db(), started.job.id);
    const overview = await getAgentOverview(db(), new Date(Date.now() + JOB_STALE_MS + 60_000));
    expect(overview.jobs[0]).toMatchObject({ status: "failed", costMicroUsd: 500_000, costIsMaximum: true });
  });

  it("does nothing without a key, and reports a worker that cannot start", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await startAgentJob(db(), { type: "write", actorId: adminId, input: {} }, noDispatch)).toEqual({ ok: false, error: MISSING_KEY_ERROR });
    vi.stubEnv("ANTHROPIC_API_KEY", FAKE_KEY);
    expect(await startAgentJob(db(), { type: "write", actorId: adminId, input: {} }, async () => { throw new Error("x"); })).toMatchObject({ ok: false });
    expect((await getAgentOverview(db())).spentMicroUsd).toBe(0);
  });
});

describe("articles are drafts", () => {
  it("saves a clean draft with the country link, and visitors cannot see it", async () => {
    const job = await run("write", { topic: "short trip", countrySlug: country }, answer(article()));
    expect(job).toMatchObject({ status: "done", costMicroUsd: COST });
    const saved = await row(job.result!.draftId!);
    expect(saved).toMatchObject({ status: "draft", publishedAt: null, scheduledAt: null, authorId: adminId });
    expect(saved.bodyHtml).not.toMatch(/<h1|<script|no-such-page|example\.org/);
    expect(saved.bodyHtml).toContain('href="/compatibility"');
    expect(saved.bodyHtml).toContain(`href="/destinations/${country}"`);
    expect((await loadBlogMeta(db(), saved.id)).countrySlug).toBe(country);
    expect(await getPublishedArticleBySlug(db(), saved.slug)).toBeNull();
    // The same address is never used twice.
    const second = await run("write", {}, answer(article()));
    expect((await row(second.result!.draftId!)).slug).toBe("stay-online-short-trip-2");
  });

  it("warns about prices and never uses a built-in address", async () => {
    const builtIn = (await loadSiteContent(db())).live[0]!.slug;
    const job = await run("write", {}, answer(article({ slug: builtIn, bodyHtml: "<p>Only $5 today.</p>" })));
    expect((await row(job.result!.draftId!)).slug).toBe(`${builtIn}-2`);
    expect(job.result!.notes!.join(" ")).toContain("price");
  });

  it("no agent file can publish except the Publish button's own function", () => {
    for (const file of readdirSync("lib/ai-agent")) {
      const source = readFileSync(`lib/ai-agent/${file}`, "utf8");
      if (file === "drafts.ts") expect(source.split("export async function publishRevision")[0]).not.toContain('status: "published"');
      else expect(source).not.toMatch(/publishRevision|status: "published"/);
    }
  });

  it("removes links the site does not have", () => {
    const result = keepAllowedLinks('<a href="/a">A</a><a href="//evil.test">B</a><a href="javascript:x">C</a>', new Set(["/a"]), new Set());
    expect(result).toEqual({ html: '<a href="/a">A</a>BC', removed: 2 });
  });
});

describe("improving an old article", () => {
  async function publishedArticle() {
    const now = new Date();
    await db().insert(blogArticles).values({
      id: "art_old", slug: "old-article", title: "Old title", excerpt: "Old", bodyHtml: '<p>Old text <a href="https://gov.example/visa">visa</a></p>', bodyText: "Old text",
      status: "published", publishedAt: new Date("2026-01-05T10:00:00Z"), authorId: adminId, createdAt: now, updatedAt: now,
    });
  }
  const improved = () => article({ title: "New title", bodyHtml: '<p>New text <a href="https://gov.example/visa">visa</a></p>' });

  it("the live article stays until Publish, then keeps its address and date; the old text can be put back", async () => {
    const { setArticleStatusAction } = await import("@/app/admin/blog/actions");
    await publishedArticle();
    const job = await run("improve", { source: "cms:art_old" }, answer(improved()));
    const draftId = job.result!.draftId!;
    expect((await row("art_old")).title).toBe("Old title");
    expect((await row(draftId)).bodyHtml).toContain("https://gov.example/visa");

    await setArticleStatusAction(form({ id: draftId, status: "published" }));
    expect(await row("art_old")).toMatchObject({ title: "New title", slug: "old-article", status: "published", publishedAt: new Date("2026-01-05T10:00:00Z") });
    expect(await row(draftId)).toMatchObject({ title: "Old title", status: "draft" });

    await setArticleStatusAction(form({ id: draftId, status: "published" }));
    expect(await row("art_old")).toMatchObject({ title: "Old title", status: "published" });
  });

  it("does not overwrite changes made after the new version was written", async () => {
    const { setArticleStatusAction } = await import("@/app/admin/blog/actions");
    await publishedArticle();
    const job = await run("improve", { source: "cms:art_old" }, answer(improved()));
    await db().update(blogArticles).set({ title: "My own edit", updatedAt: new Date(Date.now() + 5_000) }).where(eq(blogArticles.id, "art_old"));
    await expect(setArticleStatusAction(form({ id: job.result!.draftId!, status: "published" }))).rejects.toThrow();
    expect((await row("art_old")).title).toBe("My own edit");
  });

  it("the editor's Publish button does the same, and Schedule is refused", async () => {
    const { saveArticleAction } = await import("@/app/admin/blog/actions");
    await publishedArticle();
    const draftId = (await run("improve", { source: "cms:art_old" }, answer(improved()))).result!.draftId!;
    const draft = await row(draftId);
    const fields = { id: draftId, title: "Edited by me", slug: draft.slug, bodyHtml: draft.bodyHtml, lang: "en" };
    expect(await saveArticleAction({}, form({ ...fields, intent: "schedule", scheduledAt: "2099-01-01T00:00" }))).toHaveProperty("error");
    expect(await saveArticleAction({}, form({ ...fields, intent: "publish" }))).toMatchObject({ ok: true, id: "art_old", slug: "old-article", status: "published" });
    expect((await row("art_old")).title).toBe("Edited by me");
  });

  it("replaces a built-in article at the same address, and Unpublish brings the built-in one back", async () => {
    const { setArticleStatusAction, saveArticleAction } = await import("@/app/admin/blog/actions");
    for (const pick of [0, -1]) {
      const source = (await loadSiteContent(db())).live.filter((item) => item.ref.startsWith("builtin:")).at(pick)!;
      const cards = async () => (await listAllBlogCards(db())).filter((card) => card.slug === source.slug);
      const total = (await listAllBlogCards(db())).length;
      const draftId = (await run("improve", { source: source.ref }, answer(improved()))).result!.draftId!;
      expect((await cards())[0]!.title).toBe(source.title);

      await setArticleStatusAction(form({ id: draftId, status: "published" }));
      expect(await cards()).toMatchObject([{ title: "New title", categorySlug: source.categorySlug }]);
      expect((await listAllBlogCards(db())).length).toBe(total);
      expect((await publishedOverrides(db())).has(source.slug)).toBe(true);
      expect((await buildSitemap(db())).filter((entry) => entry.url.endsWith(`/blog/${source.slug}`))).toHaveLength(1);
      // It can still be edited at that address; another article cannot take it.
      const fields = { title: "Again", slug: source.slug, bodyHtml: "<p>x</p>", lang: "en", intent: "publish" };
      expect(await saveArticleAction({}, form({ ...fields, id: draftId }))).toMatchObject({ ok: true, slug: source.slug });
      expect(await saveArticleAction({}, form(fields))).toHaveProperty("error");

      await setArticleStatusAction(form({ id: draftId, status: "draft" }));
      expect(await cards()).toMatchObject([{ title: source.title }]);
      expect(await getRevision(db(), draftId)).toBeNull();
    }
  });
});

describe("check, keywords and daily draft", () => {
  it("finds missing titles, broken links, missing country links and empty categories, without Claude", async () => {
    await db().insert(blogCategories).values({ id: "cat_empty", name: "Empty one", slug: "empty-one", description: "", sortOrder: 0 }).onConflictDoNothing();
    await db().insert(blogArticles).values({
      id: "art_bad", slug: "bad-article", title: "Bad article", excerpt: "", bodyHtml: '<p><a href="/gone">x</a> <a href="/slow">y</a> <a href="/fr/plans">z</a></p>', bodyText: "x",
      status: "published", publishedAt: new Date(), authorId: adminId,
    });
    const opened: string[] = [];
    const result = await checkContent(db(), async (path) => {
      opened.push(path);
      return path === "/gone" ? 404 : path === "/slow" ? null : 200;
    });
    const problems = result.findings!.filter((item) => item.name === "Bad article").map((item) => item.problem).join("\n");
    for (const part of ["SEO title is missing", "Meta description is missing", "No link to a country page", "Broken link: /gone"]) expect(problems).toContain(part);
    expect(problems).not.toMatch(/\/slow|\/fr\/plans/);
    expect(opened).not.toContain("/fr/plans");
    expect(result.notes!.join(" ")).toContain("could not be checked");
    expect(result.findings!.filter((item) => item.area === "category" && item.name === "Empty one")).toHaveLength(2);
    await db().delete(blogCategories).where(eq(blogCategories.id, "cat_empty"));
  });

  it("the check job costs nothing and needs no key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 200 }));
    const started = await startAgentJob(db(), { type: "check", actorId: adminId, input: {} }, async () => { throw new Error("must not be used"); });
    vi.unstubAllGlobals();
    if (!started.ok) throw new Error(started.error);
    expect(await getJob(db(), started.job.id)).toMatchObject({ status: "done", costMicroUsd: 0 });
  });

  it("keeps keyword ideas but drops invented numbers and unknown countries", async () => {
    const job = await run("keywords", {}, answer({
      keywords: [
        { keyword: "esim for cruises", titleIdea: "eSIM on a cruise", countrySlug: "atlantis", why: "12,000 monthly searches." },
        { keyword: "esim for students", titleIdea: "eSIM for a semester", countrySlug: country, why: "Long stays need more data." },
      ],
    }));
    expect(job.result!.keywords).toEqual([
      { keyword: "esim for cruises", titleIdea: "eSIM on a cruise", countrySlug: "", why: "" },
      { keyword: "esim for students", titleIdea: "eSIM for a semester", countrySlug: country, why: "Long stays need more data." },
    ]);
  });

  it("the daily draft is off at first, then starts once a day and respects the limit", async () => {
    const at = (day: number, hour: number) => new Date(Date.UTC(2027, 0, day, hour));
    expect(await startDailyDraft(db(), noDispatch, at(1, 9))).toBe("not due");
    await updateSettings(db(), { monthlyLimitUsd: 5, dailyEnabled: true, actorId: adminId });
    expect(await startDailyDraft(db(), noDispatch, at(1, 3))).toBe("not due");
    const same = await Promise.all([startDailyDraft(db(), noDispatch, at(1, 9)), startDailyDraft(db(), noDispatch, at(1, 9))]);
    expect(same.sort()).toEqual(["not due", "started"]);
    expect(await startDailyDraft(db(), noDispatch, at(1, 20))).toBe("not due");
    await updateSettings(db(), { monthlyLimitUsd: 0, dailyEnabled: true, actorId: adminId });
    expect(await startDailyDraft(db(), noDispatch, at(2, 9))).toBe("limit");
    await updateSettings(db(), { monthlyLimitUsd: 5, dailyEnabled: false, actorId: adminId });
    expect(await startDailyDraft(db(), noDispatch, at(3, 9))).toBe("not due");
  });
});

describe("who can use it", () => {
  const call = async (secret: string | null, body: unknown) => {
    const { POST } = await import("@/app/api/jobs/ai-agent/route");
    return POST(new NextRequest("http://localhost/api/jobs/ai-agent", { method: "POST", headers: secret ? { "x-internal-job-secret": secret } : {}, body: JSON.stringify(body) }));
  };

  it("the worker endpoint needs the internal secret", async () => {
    const { internalJobSecret } = await import("@/lib/config");
    expect((await call(null, { action: "claim", jobId: "x" })).status).toBe(401);
    expect((await call("wrong", { action: "claim", jobId: "x" })).status).toBe(401);
    expect((await call(internalJobSecret(), { action: "publish", jobId: "x" })).status).toBe(400);
    const ok = await call(internalJobSecret(), { action: "claim", jobId: "x" });
    expect(await ok.json()).toEqual({ request: null });
  });

  it("the page shows costs and jobs but never the key", async () => {
    const { default: Page } = await import("@/app/admin/ai-agent/page");
    await run("write", {}, answer(article()));
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("$0.14");
    expect(html).toContain("Read the draft");
    expect(html).not.toContain(FAKE_KEY);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }))).toContain("Claude is not connected yet");
  });

  it("only administrators can open it or start jobs", async () => {
    const { startJobAction, saveAgentSettingsAction } = await import("@/app/admin/ai-agent/actions");
    const { default: Page } = await import("@/app/admin/ai-agent/page");
    const { canAccessAdminSection } = await import("@/lib/auth/admin-access");
    expect(canAccessAdminSection("admin", "ai_agent")).toBe(true);
    expect(canAccessAdminSection("support", "ai_agent")).toBe(false);
    const token = mockState.token;
    mockState.token = null;
    await expect(Page({ searchParams: Promise.resolve({}) })).rejects.toThrow();
    await expect(startJobAction({}, form({ type: "check" }))).rejects.toThrow();
    await expect(saveAgentSettingsAction({}, form({ monthlyLimitUsd: "5" }))).rejects.toThrow();
    mockState.token = token;
    expect(await saveAgentSettingsAction({}, form({ monthlyLimitUsd: "-1" }))).toHaveProperty("error");
    expect(await saveAgentSettingsAction({}, form({ monthlyLimitUsd: "7.5" }))).toHaveProperty("ok");
  });

  it("the browser code and the worker never expose the key", () => {
    expect(readFileSync("app/admin/ai-agent/agent-forms.tsx", "utf8")).not.toMatch(/ANTHROPIC|lib\/ai-agent/);
    expect(existsSync("netlify/functions/ai-agent-worker.ts")).toBe(true);
    const worker = readFileSync("netlify/functions/ai-agent-worker.ts", "utf8");
    expect(worker).toContain("background: true");
    expect(worker).not.toMatch(/from "@\//);
    expect(worker).not.toMatch(/console\.\w+\([^)]*(apiKey|secret)\b/);
  });
});
