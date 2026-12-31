/** The agent looks for a good topic on the web before it writes. Claude is always a stand-in here. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { DatabaseHandle } from "@/lib/db/client";
import { blogArticles, users } from "@/lib/db/schema";
import { AGENT_PRICES, maxCostMicroUsd, runAgentRequest, type AgentRequest } from "@/lib/ai-agent/claude";
import { getJob } from "@/lib/ai-agent/jobs";
import { buildAgentRequest } from "@/lib/ai-agent/prompts";
import { claimAgentRequest, completeAgentJob, outcomeSchema, startAgentJob } from "@/lib/ai-agent/run";
import { loadSiteContent } from "@/lib/ai-agent/content";
import { makeTestDb } from "./helpers/db";

const PAGE = "https://forum.example/egypt-data";
const article = {
  title: "Egypt question", slug: "egypt-question", excerpt: "e", seoTitle: "s", metaDescription: "m", countrySlug: "",
  bodyHtml: `<h2>A</h2><p>${"word ".repeat(700)}</p>`, faq: [], changes: [],
  research: { keyword: "egypt esim hotspot", why: "Travellers ask if they can share data.", sources: [PAGE, "https://invented.example/x"] },
};

function reply(blocks: object[]) {
  const events = [
    { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } },
    ...blocks.flatMap((block, index) => [{ type: "content_block_start", index, content_block: block }, { type: "content_block_stop", index }]),
    { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 50 } },
    { type: "message_stop" },
  ];
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
}

describe("research before writing", () => {
  let handle: DatabaseHandle;
  let actorId: string;
  beforeAll(async () => {
    handle = await makeTestDb();
    actorId = (await handle.db.select({ id: users.id }).from(users).where(eq(users.email, "admin@demo.local")))[0]!.id;
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await handle.close();
  });

  it("searches the web when the agent chooses the topic, not when the admin gave one", async () => {
    const own = await buildAgentRequest(handle.db, "write", {});
    expect(own.searches!.length).toBeGreaterThanOrEqual(1);
    expect(own.searches!.length).toBeLessThanOrEqual(3);
    expect(own.review).toBeTruthy();
    expect(own.user).toContain("First choose the topic");
    expect((await buildAgentRequest(handle.db, "write", { topic: "Ferries" })).searches).toBeUndefined();
    const country = (await loadSiteContent(handle.db)).destinations[0]!;
    expect((await buildAgentRequest(handle.db, "write", { countrySlug: country.slug })).searches![0]).toContain(country.name);
  });

  it("holds enough money, and one draft always fits the 10 dollar limit", async () => {
    const own = await buildAgentRequest(handle.db, "write", {});
    const without = { ...own, searches: undefined };
    expect(maxCostMicroUsd(own)).toBeGreaterThan(maxCostMicroUsd(without) + own.searches!.length * 45_000 * AGENT_PRICES.input);
    expect(maxCostMicroUsd(own)).toBeLessThan(3_000_000);
  });

  it("searches, writes with the results, then checks, and keeps the pages it really saw", async () => {
    const sent: string[] = [];
    const request: AgentRequest = { output: "article", system: "s", user: "facts", maxTokens: 1_000, review: "check it", searches: ["egypt esim"] };
    const outcome = await runAgentRequest(request, {
      apiKey: "k",
      fetch: (async (_url: unknown, init?: RequestInit) => {
        sent.push(JSON.parse(String(init!.body)).messages[0].content);
        if (sent.length === 1) {
          return reply([
            { type: "web_search_tool_result", tool_use_id: "t", content: [{ type: "web_search_result", title: "Egypt data", url: PAGE, encrypted_content: "x", page_age: null }] },
            { type: "text", text: "People ask about hotspot." },
          ]);
        }
        return reply([{ type: "text", text: JSON.stringify(sent.length === 2 ? article : { ...article, corrections: [] }) }]);
      }) as typeof fetch,
    });
    expect(sent).toHaveLength(3);
    expect(sent[0]).toBe("egypt esim");
    expect(sent[1]).toContain("People ask about hotspot.");
    // Web pages are not a source of facts, so the fact checker does not get them.
    expect(sent[2]).not.toContain("People ask about hotspot.");
    expect(outcome).toMatchObject({ ok: true, corrections: [], found: [PAGE], usage: { inputTokens: 300 } });
    expect(JSON.parse((outcome as { text: string }).text).research.keyword).toBe("egypt esim hotspot");
  });

  it("tells the admin why this topic was chosen, only with real pages and without invented numbers", async () => {
    const run = async (research: typeof article.research) => {
      const started = await startAgentJob(handle.db, { type: "write", actorId, input: {} }, async () => undefined);
      if (!started.ok) throw new Error(started.error);
      expect((await claimAgentRequest(handle.db, started.job.id)) as AgentRequest).toHaveProperty("searches");
      const usage = { inputTokens: 1, outputTokens: 1, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: 0 };
      await completeAgentJob(handle.db, started.job.id, outcomeSchema.parse({ ok: true, text: JSON.stringify({ ...article, research }), usage, corrections: [], found: [PAGE] }));
      return (await getJob(handle.db, started.job.id))!.result!;
    };
    const result = await run(article.research);
    const notes = result.notes!.join("\n");
    expect(notes).toContain("egypt esim hotspot");
    expect(notes).toContain("Travellers ask if they can share data.");
    expect(notes).toContain(PAGE);
    expect(notes).not.toContain("invented.example");
    const [draft] = await handle.db.select().from(blogArticles).where(eq(blogArticles.id, result.draftId!));
    expect(draft!.status).toBe("draft");

    const invented = (await run({ ...article.research, why: "12,000 monthly searches.", sources: [] })).notes!.join("\n");
    expect(invented).not.toContain("12,000");
    expect(invented).toContain("the agent's own idea");
  });
});
