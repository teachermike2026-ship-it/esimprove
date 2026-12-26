/** Starts jobs, prepares the request for Claude and saves the answer. */
import { z } from "zod";
import type { Database } from "@/lib/db/client";
import { recordAudit } from "@/lib/audit";
import { askClaude, articleSchema, keywordsSchema, maxCostMicroUsd, type AgentOutcome, type AgentRequest } from "./claude";
import { checkContent } from "./check";
import { loadSiteContent } from "./content";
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
  type CreateJobResult,
} from "./jobs";
import { buildAgentRequest } from "./prompts";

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
  if (!claudeKeyIsSet()) return { ok: false, error: MISSING_KEY_ERROR };
  let request: AgentRequest;
  try {
    request = await buildAgentRequest(db, input.type, input.input);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The job could not be prepared." };
  }
  const created = await createJob(db, { ...input, reserveMicroUsd: maxCostMicroUsd(request) });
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
export async function claimAgentRequest(db: Database, jobId: string): Promise<AgentRequest | null> {
  const job = await claimJob(db, jobId);
  if (!job) return null;
  try {
    const request = await buildAgentRequest(db, job.type, job.input);
    // The site may have grown since the job was created: never ask for more than was reserved.
    if (maxCostMicroUsd(request) > job.reservedMicroUsd) throw new Error("The job became larger than planned. Start it again.");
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
});

export const outcomeSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), text: z.string().max(400_000), usage: usageSchema }),
  z.object({ ok: z.literal(false), error: z.string().max(500), usage: usageSchema.nullable(), billed: z.boolean() }),
]);

const INVENTED_NUMBERS = /\d[\d,.]*\s*k?\s*(?:monthly\s+)?(?:searches|visits|visitors|clicks|impressions)|search volume|keyword difficulty/i;

async function saveAnswer(db: Database, job: AiJob, text: string): Promise<AiJobResult> {
  const content = await loadSiteContent(db);
  if (job.type === "keywords") {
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
        }))
        .filter((item) => item.keyword),
      notes: ["Ideas from Claude, not measured search data. Check real searches in Search Console."],
    };
  }
  const article = articleSchema.parse(JSON.parse(text));
  const source = job.type === "improve" ? content.live.find((item) => item.ref === job.input.source) : undefined;
  if (job.type === "improve" && !source) throw new Error("The old article is no longer published, so the new version was not saved.");
  const draft = await saveAgentDraft(db, article, { actorId: job.actorId, countrySlug: job.input.countrySlug, source, content });
  return {
    draftId: draft.id,
    draftTitle: draft.title,
    notes: draft.notes,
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
    await finishJob(db, jobId, { result: await saveAnswer(db, job, outcome.text) });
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
  await completeAgentJob(db, jobId, await askClaude(request, { apiKey: process.env.ANTHROPIC_API_KEY ?? "" }));
}
