/** The agent's second request, which checks an article before it is saved. Claude is always a stand-in here. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, like } from "drizzle-orm";
import type { DatabaseHandle } from "@/lib/db/client";
import { blogArticles, systemSettings, users } from "@/lib/db/schema";
import { costMicroUsd, maxCostMicroUsd, runAgentRequest, type AgentOutcome, type AgentRequest } from "@/lib/ai-agent/claude";
import { loadSiteContent } from "@/lib/ai-agent/content";
import { getJob } from "@/lib/ai-agent/jobs";
import { buildAgentRequest } from "@/lib/ai-agent/prompts";
import { claimAgentRequest, completeAgentJob, outcomeSchema, startAgentJob } from "@/lib/ai-agent/run";
import { makeTestDb } from "./helpers/db";

const REQUEST: AgentRequest = { output: "article", system: "rules", user: "facts", maxTokens: 1_000, review: "check it" };
const draft = {
  title: "Island trip",
  slug: "island-trip",
  excerpt: "Short.",
  seoTitle: "Island trip",
  metaDescription: "About a trip.",
  countrySlug: "",
  bodyHtml: `<p>Strong coverage on every island.</p><p>${"word ".repeat(700)}</p>`,
  faq: [],
  changes: [],
};
const fixed = { ...draft, bodyHtml: `<p>Check the network's own coverage map.</p><p>${"word ".repeat(700)}</p>` };

function stream(value: unknown, stopReason = "end_turn") {
  const events = [
    { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: typeof value === "string" ? value : JSON.stringify(value) } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 50 } },
    { type: "message_stop" },
  ];
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });
}

/** Answers the requests in order and keeps what was sent. */
function claude(...replies: (() => Response | Promise<Response>)[]) {
  const sent: string[] = [];
  return {
    sent,
    fetch: (async (_url: unknown, init?: RequestInit) => {
      sent.push(JSON.parse(String(init!.body)).messages[0].content);
      return replies[sent.length - 1]!();
    }) as typeof fetch,
  };
}

describe("the self-check", () => {
  it("sends the draft back with the same facts and keeps the corrected article", async () => {
    const stub = claude(() => stream(draft), () => stream({ ...fixed, corrections: ["Removed a signal claim."] }));
    const outcome = await runAgentRequest(REQUEST, { apiKey: "k", fetch: stub.fetch });
    expect(stub.sent).toHaveLength(2);
    for (const part of ["facts", "Strong coverage on every island", "check it"]) expect(stub.sent[1]).toContain(part);
    expect(outcome).toMatchObject({ ok: true, corrections: ["Removed a signal claim."], usage: { inputTokens: 200, outputTokens: 100 } });
    expect(JSON.parse((outcome as { text: string }).text)).toEqual(fixed);
  });

  it("keeps the first article, and the cost of both requests, when only the check fails", async () => {
    const cut = await runAgentRequest(REQUEST, { apiKey: "k", fetch: claude(() => stream(draft), () => stream('{"title":"ha', "max_tokens")).fetch });
    expect(cut).toMatchObject({ ok: true, corrections: null, usage: { inputTokens: 200, outputTokens: 100 } });
    expect(JSON.parse((cut as { text: string }).text)).toEqual(draft);
    const wrongForm = await runAgentRequest(REQUEST, { apiKey: "k", fetch: claude(() => stream(draft), () => stream({ title: "only" })).fetch });
    expect(wrongForm).toMatchObject({ ok: true, corrections: null });
    // The connection broke: the cost is unknown, so the most it can cost is counted.
    const broken = await runAgentRequest(REQUEST, { apiKey: "k", fetch: claude(() => stream(draft), () => Promise.reject(new Error("offline"))).fetch });
    expect(broken).toMatchObject({ ok: true, corrections: null });
    const cost = costMicroUsd((broken as Extract<AgentOutcome, { ok: true }>).usage);
    expect(cost).toBeGreaterThan(1_000 * 20);
    expect(cost).toBeLessThanOrEqual(maxCostMicroUsd(REQUEST));
  });

  it("is not done when the article failed or when no check was asked", async () => {
    const failed = claude(() => stream("", "refusal"));
    expect(await runAgentRequest(REQUEST, { apiKey: "k", fetch: failed.fetch })).toMatchObject({ ok: false });
    expect(failed.sent).toHaveLength(1);
    const plain = claude(() => stream(draft));
    expect(await runAgentRequest({ ...REQUEST, review: undefined }, { apiKey: "k", fetch: plain.fetch })).not.toHaveProperty("corrections");
    expect(plain.sent).toHaveLength(1);
  });

  it("the money held for a job covers both requests", () => {
    const once = maxCostMicroUsd({ ...REQUEST, review: undefined });
    expect(maxCostMicroUsd(REQUEST)).toBeGreaterThanOrEqual(2 * once + 1_000 * 4);
  });
});

describe("in a job", () => {
  let handle: DatabaseHandle;
  let adminId = "";
  const db = () => handle.db;
  beforeAll(async () => {
    handle = await makeTestDb();
    adminId = (await db().select({ id: users.id }).from(users).where(eq(users.email, "admin@demo.local")))[0]!.id;
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await handle.close();
  });
  beforeEach(async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    await db().delete(systemSettings).where(like(systemSettings.key, "ai-agent-%"));
    await db().delete(blogArticles).where(like(blogArticles.id, "art_%"));
  });

  async function run(corrections: string[] | null, article = fixed) {
    const started = await startAgentJob(db(), { type: "write", actorId: adminId, input: {} }, async () => undefined);
    if (!started.ok) throw new Error(started.error);
    expect(await claimAgentRequest(db(), started.job.id)).toMatchObject({ review: expect.stringContaining("fact checker") });
    const usage = { inputTokens: 1, outputTokens: 1, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: 0 };
    // Through JSON and the endpoint's own rules, as the worker sends it.
    const outcome = outcomeSchema.parse(JSON.parse(JSON.stringify({ ok: true, text: JSON.stringify(article), usage, corrections })));
    await completeAgentJob(db(), started.job.id, outcome);
    return (await getJob(db(), started.job.id))!.result!;
  }

  it("shows what was corrected, and says so when the check could not be done", async () => {
    expect(await run(["Removed a signal claim."])).toMatchObject({ corrections: ["Removed a signal claim."] });
    expect((await run(null)).notes!.join(" ")).toContain("self-check could not be done");
  });

  it("warns when the text still rates the signal somewhere", async () => {
    expect((await run([], draft)).notes!.join(" ")).toContain("Strong coverage");
    expect((await run([])).notes!.join(" ")).not.toContain("rates the signal");
  });

  it("articles are checked, keyword ideas are not, and every guide is listed with what it contains", async () => {
    const write = await buildAgentRequest(db(), "write", {});
    expect(write.review).toBeTruthy();
    expect(write.user).toContain("/guides/install-ios");
    expect(write.system).toContain("coverage map");
    expect((await buildAgentRequest(db(), "keywords", {})).review).toBeUndefined();
    const source = (await loadSiteContent(db())).live[0]!.ref;
    expect((await buildAgentRequest(db(), "improve", { source })).review).toBeTruthy();
  });
});
