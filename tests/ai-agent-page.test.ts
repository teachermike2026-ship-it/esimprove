/** What the AI Agent page shows for the website check, mistakes and keywords from the web. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import type { DatabaseHandle } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { createSession } from "@/lib/auth/session";
import { loadSiteContent } from "@/lib/ai-agent/content";
import { getJob } from "@/lib/ai-agent/jobs";
import { claimAgentRequest, completeAgentJob, startAgentJob } from "@/lib/ai-agent/run";
import { htmlToText } from "@/lib/sanitize";
import { makeTestDb } from "./helpers/db";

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
const db = () => handle.db;

beforeAll(async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  handle = await makeTestDb();
  mockState.db = handle.db;
  adminId = (await db().select({ id: users.id }).from(users).where(eq(users.email, "admin@demo.local")))[0]!.id;
  mockState.token = (await createSession(db(), adminId, { ttlMinutes: 60 })).token;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await handle.close();
});

async function run(type: "site" | "mistakes" | "keywords", answer: unknown, found?: string[]) {
  const started = await startAgentJob(db(), { type, actorId: adminId, input: {} }, async () => undefined);
  if (!started.ok) throw new Error(started.error);
  await claimAgentRequest(db(), started.job.id);
  const usage = { inputTokens: 0, outputTokens: type === "site" ? 0 : 10_000, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: 0 };
  await completeAgentJob(db(), started.job.id, { ok: true, text: JSON.stringify(answer), usage, ...(found ? { found } : {}) });
  return (await getJob(db(), started.job.id))!;
}

describe("the AI Agent page", () => {
  it("shows website problems, mistakes with a way to fix them, and keyword sources", async () => {
    const article = (await loadSiteContent(db())).live[0]!;
    await run("site", { findings: [{ path: "/destinations/greece", problem: "The meta description is too long (181 characters). Aim for about 155." }], opened: 292, links: 80, notChecked: 0 });
    await run("mistakes", { mistakes: [{ ref: article.ref, quote: htmlToText(article.html).slice(0, 80), problem: "Says how good the signal is.", fix: "Remove it." }] });
    await run("keywords", { keywords: [{ keyword: "esim for a layover", titleIdea: "Do You Need an eSIM for a Layover?", countrySlug: "", why: "Short stops.", sources: ["https://www.forum.example/q"] }] }, ["https://www.forum.example/q"]);

    const { default: Page } = await import("@/app/admin/ai-agent/page");
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ article: article.ref }) }));
    for (const part of ["Check the whole website", "Find mistakes in the articles", "Find new keywords online"]) expect(html).toContain(part);
    expect(html).toContain("Opened 292 pages and 80 more links.");
    expect(html).toContain("Possible mistakes: 1.");
    expect(html).toContain("Let the agent fix this article");
    expect(html).toContain(">forum.example</a>");
    // The article to fix is already chosen in the Improve form.
    expect(html).toMatch(new RegExp(`<option value="${article.ref}" selected`));
  });

  it("Improve is told which mistakes were found in that article", async () => {
    const article = (await loadSiteContent(db())).live[0]!;
    const { startJobAction } = await import("@/app/admin/ai-agent/actions");
    const data = new FormData();
    data.set("type", "improve");
    data.set("source", article.ref);
    await startJobAction({}, data);
    const { getAgentOverview } = await import("@/lib/ai-agent/jobs");
    const job = (await getAgentOverview(db())).jobs.find((item) => item.type === "improve")!;
    expect(job.input.fixes).toContain("Says how good the signal is. Fix: Remove it.");
  });
});
