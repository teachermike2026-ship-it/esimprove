/** What the first real research draft (31 December 2026) taught us. Claude is always a stand-in here. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { DatabaseHandle } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { loadBlogMeta } from "@/lib/blog-meta";
import { runAgentRequest, type AgentRequest } from "@/lib/ai-agent/claude";
import { loadSiteContent } from "@/lib/ai-agent/content";
import { saveAgentDraft } from "@/lib/ai-agent/drafts";
import { buildAgentRequest } from "@/lib/ai-agent/prompts";
import { outcomeSchema } from "@/lib/ai-agent/run";
import { makeTestDb } from "./helpers/db";

const REQUEST: AgentRequest = { output: "article", system: "rules", user: "facts", maxTokens: 1_000, review: "check it" };
const draft = {
  title: "Trip", slug: "trip", excerpt: "Short.", seoTitle: "Trip", metaDescription: "About a trip.", countrySlug: "",
  bodyHtml: `<p>${"word ".repeat(700)}</p>`, faq: [], changes: [],
};
const fixed = { ...draft, title: "Better trip" };

function stream(text: string, stopReason = "end_turn") {
  const events = [
    { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 50 } },
    { type: "message_stop" },
  ];
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
}

async function check(text: string, stopReason?: string) {
  const replies = [stream(JSON.stringify(draft)), stream(text, stopReason)];
  const outcome = await runAgentRequest(REQUEST, { apiKey: "k", fetch: (async () => replies.shift()!) as typeof fetch });
  // Through the endpoint's own rules, as the worker sends it.
  return outcomeSchema.parse(JSON.parse(JSON.stringify(outcome))) as Extract<typeof outcome, { ok: true }>;
}

describe("the self-check", () => {
  it("says why it could not be done", async () => {
    expect(await check('{"title":"ha', "max_tokens")).toMatchObject({ corrections: null, checkError: expect.stringContaining("cut off") });
    expect(await check('{"title":"only"}')).toMatchObject({ corrections: null, checkError: expect.stringContaining("right form") });
  });

  it("keeps a corrected article that came in a code block or without its list of corrections", async () => {
    const inBlock = await check(`\`\`\`json\n${JSON.stringify({ ...fixed, corrections: ["Better title."] })}\n\`\`\``);
    expect(inBlock.corrections).toEqual(["Better title."]);
    expect(JSON.parse(inBlock.text).title).toBe("Better trip");
    const noList = await check(JSON.stringify(fixed));
    expect(JSON.parse(noList.text).title).toBe("Better trip");
    expect(noList).not.toHaveProperty("checkError");
  });
});

describe("with the site's own data", () => {
  let handle: DatabaseHandle;
  let adminId = "";
  beforeAll(async () => {
    handle = await makeTestDb();
    adminId = (await handle.db.select({ id: users.id }).from(users).where(eq(users.email, "admin@demo.local")))[0]!.id;
  });
  afterAll(() => handle.close());

  it("finds the country page when the agent returns its whole path", async () => {
    const content = await loadSiteContent(handle.db);
    const { slug } = content.destinations[0]!;
    for (const countrySlug of [`/destinations/${slug}`, slug]) {
      const saved = await saveAgentDraft(handle.db, { ...draft, countrySlug }, { actorId: adminId, content });
      expect((await loadBlogMeta(handle.db, saved.id)).countrySlug).toBe(slug);
    }
  });

  it("leaves more room than the daily draft that was cut off at 20,000 tokens", async () => {
    expect((await buildAgentRequest(handle.db, "write", {})).maxTokens).toBeGreaterThan(20_000);
  });
});
