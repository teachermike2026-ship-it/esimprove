/**
 * AI Agent jobs, their cost and the monthly limit.
 *
 * Everything lives in the existing `system_settings` table (one row per job,
 * key `ai-agent-job:<id>`, plus one settings row), so no database migration is
 * needed. Changes that depend on the month's total run while holding a lock on
 * the settings row: two jobs started at once cannot both use the last dollars.
 *
 * Money rule: a job reserves the most it can cost before it starts. It only
 * starts when "spent + reserved + this job" fits in the limit.
 */
import { and, desc, eq, gte, like, lt } from "drizzle-orm";
import type { Database, DatabaseExecutor } from "@/lib/db/client";
import { systemSettings } from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import { costMicroUsd, type AgentUsage } from "./claude";

export const AI_JOB_TYPES = ["write", "improve", "check", "site", "mistakes", "keywords", "promote"] as const;
export type AiJobType = (typeof AI_JOB_TYPES)[number];
export type AiJobStatus = "queued" | "running" | "saving" | "done" | "failed";

export interface AiJobInput {
  topic?: string;
  countrySlug?: string;
  /** "cms:<article id>" or "builtin:<slug>". */
  source?: string;
  /** Mistakes to fix in that article, found by an earlier job. */
  fixes?: string;
}

export interface CheckFinding {
  area: "article" | "category" | "page";
  name: string;
  /** Where the owner can fix or read it. */
  href: string;
  problem: string;
  /** Built into the website's code: cannot be edited in the admin. */
  builtIn: boolean;
  /** A mistake in the text: the sentence, how to fix it, and the article for the Improve job. */
  quote?: string;
  fix?: string;
  source?: string;
}

export interface KeywordIdea {
  keyword: string;
  titleIdea: string;
  countrySlug: string;
  why: string;
  /** Pages the web search really returned. */
  sources?: string[];
}

export interface AiJobResult {
  draftId?: string;
  draftTitle?: string;
  notes?: string[];
  changes?: string[];
  /** What the self-check corrected in the article. */
  corrections?: string[];
  findings?: CheckFinding[];
  checked?: { articles: number; categories: number; links: number };
  /** Counted by the website check. */
  site?: { pages: number; links: number; bots?: string[]; averageMs?: number; slowest?: { path: string; ms: number }[] };
  /** Web searches of travellers' questions: where this shop stands in the results (1 = first, null = not found). */
  visibility?: { words: string; position: number | null; others: string[] }[];
  /** Other websites that name the shop. */
  mentions?: { title: string; url: string }[];
  /** Texts for the owner to post. Nothing is sent. */
  replies?: { url: string; question: string; reply: string }[];
  pitches?: { audience: string; subject: string; text: string }[];
  /** Counted by the search for mistakes. */
  read?: number;
  keywords?: KeywordIdea[];
}

export interface AiJob {
  id: string;
  type: AiJobType;
  status: AiJobStatus;
  trigger: "manual" | "daily";
  /** Admin who pressed the button (or switched the daily draft on). */
  actorId: string;
  input: AiJobInput;
  reservedMicroUsd: number;
  costMicroUsd: number;
  /** True when Claude did not report the amount, so the maximum is counted. */
  costIsMaximum: boolean;
  usage: AgentUsage | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
  result: AiJobResult | null;
}

export interface AiAgentSettings {
  monthlyLimitUsd: number;
  dailyEnabled: boolean;
  /** Admin who switched the daily draft on: the author of the daily drafts. */
  dailyActorId: string;
  /** UTC day (YYYY-MM-DD) of the last daily draft attempt. */
  lastDailyDate: string;
  lastDailyNote: string;
}

export const DEFAULT_AI_SETTINGS: AiAgentSettings = {
  monthlyLimitUsd: 10,
  dailyEnabled: false,
  dailyActorId: "",
  lastDailyDate: "",
  lastDailyNote: "",
};
export const MAX_MONTHLY_LIMIT_USD = 500;
export const MAX_ACTIVE_JOBS = 3;
/** The background function ends after 15 minutes at the latest. */
export const JOB_STALE_MS = 17 * 60 * 1000;

const JOB_PREFIX = "ai-agent-job:";
const SETTINGS_KEY = "ai-agent-settings";
const ACTIVE: AiJobStatus[] = ["queued", "running", "saving"];

export function isActive(job: AiJob): boolean {
  return ACTIVE.includes(job.status);
}

export function normalizeSettings(raw: unknown): AiAgentSettings {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof AiAgentSettings, unknown>>;
  const limit = Number(input.monthlyLimitUsd ?? DEFAULT_AI_SETTINGS.monthlyLimitUsd);
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    monthlyLimitUsd: Number.isFinite(limit)
      ? Math.min(MAX_MONTHLY_LIMIT_USD, Math.max(0, Math.round(limit * 100) / 100))
      : DEFAULT_AI_SETTINGS.monthlyLimitUsd,
    dailyEnabled: input.dailyEnabled === true,
    dailyActorId: text(input.dailyActorId),
    lastDailyDate: text(input.lastDailyDate),
    lastDailyNote: text(input.lastDailyNote),
  };
}

export function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

async function readSettings(db: DatabaseExecutor): Promise<AiAgentSettings> {
  const [row] = await db
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(eq(systemSettings.key, SETTINGS_KEY))
    .limit(1);
  return normalizeSettings(row?.value);
}

async function writeSettings(tx: DatabaseExecutor, settings: AiAgentSettings): Promise<void> {
  await tx
    .update(systemSettings)
    .set({ value: { ...settings }, updatedAt: new Date() })
    .where(eq(systemSettings.key, SETTINGS_KEY));
}

/** Runs `work` while no other request can change jobs or settings. */
async function locked<T>(db: Database, work: (tx: DatabaseExecutor, settings: AiAgentSettings) => Promise<T>): Promise<T> {
  await db
    .insert(systemSettings)
    .values({ id: newId("sysset"), key: SETTINGS_KEY, value: { ...DEFAULT_AI_SETTINGS } })
    .onConflictDoNothing();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ value: systemSettings.value })
      .from(systemSettings)
      .where(eq(systemSettings.key, SETTINGS_KEY))
      .for("update");
    return work(tx, normalizeSettings(row?.value));
  });
}

async function saveJob(db: DatabaseExecutor, job: AiJob): Promise<void> {
  await db
    .update(systemSettings)
    .set({ value: { ...job }, updatedAt: new Date() })
    .where(eq(systemSettings.key, `${JOB_PREFIX}${job.id}`));
}

export async function getJob(db: DatabaseExecutor, id: string): Promise<AiJob | null> {
  const [row] = await db
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(eq(systemSettings.key, `${JOB_PREFIX}${id}`))
    .limit(1);
  return row ? (row.value as unknown as AiJob) : null;
}

/** Jobs that count for this month: created in it. A job row never changes after it ends. */
async function jobsThisMonth(db: DatabaseExecutor, now: Date): Promise<AiJob[]> {
  const start = monthStart(now);
  const rows = await db
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(and(like(systemSettings.key, `${JOB_PREFIX}%`), gte(systemSettings.updatedAt, start)));
  return rows.map((row) => row.value as unknown as AiJob).filter((job) => new Date(job.createdAt) >= start);
}

/** What a job counts for: its real cost, or what it reserved while it is not finished. */
export function countedMicroUsd(job: AiJob): number {
  return isActive(job) && job.status !== "saving" ? job.reservedMicroUsd : job.costMicroUsd;
}

/** Ends jobs whose worker died. If Claude may have been called, the reserved amount stays counted. */
async function endStaleJobs(db: DatabaseExecutor, now: Date): Promise<void> {
  const rows = await db
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(and(like(systemSettings.key, `${JOB_PREFIX}%`), lt(systemSettings.updatedAt, new Date(now.getTime() - JOB_STALE_MS)), gte(systemSettings.updatedAt, new Date(now.getTime() - 40 * 86_400_000))));
  for (const row of rows) {
    const job = row.value as unknown as AiJob;
    if (!isActive(job)) continue;
    const unknownCost = job.status === "running";
    await saveJob(db, {
      ...job,
      status: "failed",
      costMicroUsd: unknownCost ? job.reservedMicroUsd : job.costMicroUsd,
      costIsMaximum: unknownCost,
      finishedAt: now.toISOString(),
      error: "The job took too long and was stopped. Try again.",
    });
  }
}

export interface AiAgentOverview {
  settings: AiAgentSettings;
  spentMicroUsd: number;
  /** Held for jobs that are still running. */
  reservedMicroUsd: number;
  limitReached: boolean;
  jobs: AiJob[];
}

export async function getAgentOverview(db: Database, now = new Date()): Promise<AiAgentOverview> {
  await locked(db, (tx) => endStaleJobs(tx, now));
  const [settings, month, recent] = await Promise.all([
    readSettings(db),
    jobsThisMonth(db, now),
    db
      .select({ value: systemSettings.value })
      .from(systemSettings)
      .where(like(systemSettings.key, `${JOB_PREFIX}%`))
      .orderBy(desc(systemSettings.updatedAt))
      .limit(40),
  ]);
  const counted = month.reduce((sum, job) => sum + countedMicroUsd(job), 0);
  const reserved = month.filter((job) => isActive(job) && job.status !== "saving").reduce((sum, job) => sum + job.reservedMicroUsd, 0);
  return {
    settings,
    spentMicroUsd: counted - reserved,
    reservedMicroUsd: reserved,
    limitReached: counted >= settings.monthlyLimitUsd * 1_000_000,
    jobs: recent
      .map((row) => row.value as unknown as AiJob)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export type CreateJobResult = { ok: true; job: AiJob } | { ok: false; error: string };

function dollars(microUsd: number): string {
  return `$${(microUsd / 1_000_000).toFixed(2)}`;
}

async function createLocked(
  tx: DatabaseExecutor,
  settings: AiAgentSettings,
  input: { type: AiJobType; trigger: AiJob["trigger"]; actorId: string; input: AiJobInput; reserveMicroUsd: number },
  now: Date,
): Promise<CreateJobResult> {
  await endStaleJobs(tx, now);
  const month = await jobsThisMonth(tx, now);
  if (month.filter(isActive).length >= MAX_ACTIVE_JOBS) {
    return { ok: false, error: `${MAX_ACTIVE_JOBS} jobs are already running. Wait until one is finished.` };
  }
  const limit = settings.monthlyLimitUsd * 1_000_000;
  const counted = month.reduce((sum, job) => sum + countedMicroUsd(job), 0);
  if (counted >= limit) {
    return { ok: false, error: `Stopped: this month's limit of ${dollars(limit)} is reached. Raise the limit or wait for next month.` };
  }
  if (counted + input.reserveMicroUsd > limit) {
    return {
      ok: false,
      error: `Stopped: this job can cost up to ${dollars(input.reserveMicroUsd)}, and only ${dollars(limit - counted)} of this month's ${dollars(limit)} limit is left.`,
    };
  }
  const job: AiJob = {
    id: newId("aijob"),
    type: input.type,
    status: "queued",
    trigger: input.trigger,
    actorId: input.actorId,
    input: input.input,
    reservedMicroUsd: input.reserveMicroUsd,
    costMicroUsd: 0,
    costIsMaximum: false,
    usage: null,
    createdAt: now.toISOString(),
    startedAt: null,
    finishedAt: null,
    error: null,
    result: null,
  };
  await tx.insert(systemSettings).values({
    id: newId("sysset"),
    key: `${JOB_PREFIX}${job.id}`,
    value: { ...job },
    updatedAt: now,
  });
  return { ok: true, job };
}

export function createJob(
  db: Database,
  input: { type: AiJobType; actorId: string; input: AiJobInput; reserveMicroUsd: number },
  now = new Date(),
): Promise<CreateJobResult> {
  return locked(db, (tx, settings) => createLocked(tx, settings, { ...input, trigger: "manual" }, now));
}

/** The hour (UTC) from which the daily draft may start. */
export const DAILY_HOUR_UTC = 6;

/**
 * Creates today's draft job, at most once per UTC day. Returns null when the
 * switch is off, it is too early, or today's attempt was already made.
 */
export function createDailyJob(db: Database, reserveMicroUsd: number, now = new Date()): Promise<CreateJobResult | null> {
  return locked(db, async (tx, settings) => {
    const today = now.toISOString().slice(0, 10);
    if (!settings.dailyEnabled || now.getUTCHours() < DAILY_HOUR_UTC || settings.lastDailyDate === today) return null;
    const result = await createLocked(
      tx,
      settings,
      { type: "write", trigger: "daily", actorId: settings.dailyActorId, input: {}, reserveMicroUsd },
      now,
    );
    await writeSettings(tx, { ...settings, lastDailyDate: today, lastDailyNote: result.ok ? "Started" : result.error });
    return result;
  });
}

/** Cheap check for the 15-minute worker, so it does no other work on most runs. */
export async function dailyDraftIsDue(db: Database, now = new Date()): Promise<boolean> {
  const settings = await readSettings(db);
  return settings.dailyEnabled && now.getUTCHours() >= DAILY_HOUR_UTC && settings.lastDailyDate !== now.toISOString().slice(0, 10);
}

export function updateSettings(
  db: Database,
  change: { monthlyLimitUsd: number; dailyEnabled: boolean; actorId: string },
): Promise<AiAgentSettings> {
  return locked(db, async (tx, settings) => {
    const next = normalizeSettings({
      ...settings,
      monthlyLimitUsd: change.monthlyLimitUsd,
      dailyEnabled: change.dailyEnabled,
      dailyActorId: change.dailyEnabled && !settings.dailyEnabled ? change.actorId : settings.dailyActorId || change.actorId,
    });
    await writeSettings(tx, next);
    return next;
  });
}

/** queued → running, once. A second worker for the same job gets null. */
export function claimJob(db: Database, id: string, now = new Date()): Promise<AiJob | null> {
  return locked(db, async (tx) => {
    const job = await getJob(tx, id);
    if (!job || job.status !== "queued") return null;
    const next: AiJob = { ...job, status: "running", startedAt: now.toISOString() };
    await saveJob(tx, next);
    return next;
  });
}

/** running → saving, once. The cost is recorded here, before anything else can fail. */
export function recordJobCost(
  db: Database,
  id: string,
  cost: { usage: AgentUsage | null; billed: boolean },
): Promise<AiJob | null> {
  return locked(db, async (tx) => {
    const job = await getJob(tx, id);
    if (!job || job.status !== "running") return null;
    const unknown = !cost.usage && cost.billed;
    const next: AiJob = {
      ...job,
      status: "saving",
      usage: cost.usage,
      costMicroUsd: cost.usage ? costMicroUsd(cost.usage) : unknown ? job.reservedMicroUsd : 0,
      costIsMaximum: unknown,
    };
    await saveJob(tx, next);
    return next;
  });
}

export async function finishJob(
  db: Database,
  id: string,
  end: { result: AiJobResult } | { error: string },
  now = new Date(),
): Promise<void> {
  await locked(db, async (tx) => {
    const job = await getJob(tx, id);
    if (!job || !isActive(job)) return;
    await saveJob(tx, {
      ...job,
      status: "error" in end ? "failed" : "done",
      error: "error" in end ? end.error : null,
      result: "error" in end ? null : end.result,
      finishedAt: now.toISOString(),
    });
  });
}
