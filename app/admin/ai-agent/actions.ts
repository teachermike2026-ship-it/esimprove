"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/guards";
import { recordAudit } from "@/lib/audit";
import { getDb } from "@/lib/db/client";
import { dispatchAgentJob } from "@/lib/ai-agent/dispatch";
import { AI_JOB_TYPES, getAgentOverview, MAX_MONTHLY_LIMIT_USD, updateSettings, type AiJobInput, type AiJobType } from "@/lib/ai-agent/jobs";
import { startAgentJob } from "@/lib/ai-agent/run";
import { getDestinationBySlug } from "@/lib/catalog";

export type AgentActionState = { ok?: string; error?: string };

const STARTED: Record<AiJobType, string> = {
  write: "Started. The draft appears below in a few minutes.",
  improve: "Started. The new version appears below as a draft in a few minutes.",
  check: "Check finished. See the result below.",
  site: "Started. The result appears below in a few minutes.",
  mistakes: "Started. The mistakes appear below in a few minutes.",
  keywords: "Started. The ideas appear below in a few minutes.",
  promote: "Started. The texts appear below in a few minutes.",
};

function text(formData: FormData, key: string, max: number): string {
  return String(formData.get(key) ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export async function startJobAction(_prev: AgentActionState, formData: FormData): Promise<AgentActionState> {
  const admin = await requireAdmin("/admin/ai-agent");
  const type = AI_JOB_TYPES.find((item) => item === formData.get("type"));
  if (!type) return { error: "Choose a job." };
  const db = await getDb();

  const input: AiJobInput = {};
  if (type === "write" || type === "keywords" || type === "promote") {
    const topic = text(formData, "topic", 300);
    if (topic) input.topic = topic;
  }
  if (type === "write") {
    const countrySlug = text(formData, "countrySlug", 120);
    if (countrySlug) {
      if (!(await getDestinationBySlug(db, countrySlug))) return { error: "That country page does not exist." };
      input.countrySlug = countrySlug;
    }
  }
  if (type === "improve") {
    input.source = text(formData, "source", 200);
    if (!input.source) return { error: "Choose the article to improve." };
    // The newest search for mistakes tells the agent what to fix in this article.
    const last = (await getAgentOverview(db)).jobs.find((job) => job.type === "mistakes" && job.status === "done");
    const fixes = (last?.result?.findings ?? []).filter((item) => item.source === input.source).map((item) => `- "${item.quote}": ${item.problem} Fix: ${item.fix}`);
    if (fixes.length) input.fixes = fixes.join("\n").slice(0, 6_000);
  }

  const result = await startAgentJob(db, { type, actorId: admin.id, input }, dispatchAgentJob);
  revalidatePath("/admin/ai-agent");
  return result.ok ? { ok: STARTED[type] } : { error: result.error };
}

export async function saveAgentSettingsAction(_prev: AgentActionState, formData: FormData): Promise<AgentActionState> {
  const admin = await requireAdmin("/admin/ai-agent");
  const raw = text(formData, "monthlyLimitUsd", 12).replace(",", ".");
  const monthlyLimitUsd = Number(raw);
  if (!raw || !Number.isFinite(monthlyLimitUsd) || monthlyLimitUsd < 0 || monthlyLimitUsd > MAX_MONTHLY_LIMIT_USD) {
    return { error: `Type a limit from 0 to ${MAX_MONTHLY_LIMIT_USD} dollars.` };
  }
  const db = await getDb();
  const settings = await updateSettings(db, { monthlyLimitUsd, dailyEnabled: formData.get("dailyEnabled") === "on", actorId: admin.id });
  await recordAudit(db, {
    actorType: "admin",
    actorId: admin.id,
    action: "ai_agent.settings",
    entityType: "ai_agent",
    entityId: "settings",
    metadata: { monthlyLimitUsd: settings.monthlyLimitUsd, dailyEnabled: settings.dailyEnabled },
  });
  revalidatePath("/admin/ai-agent");
  return { ok: `Saved. Limit: $${settings.monthlyLimitUsd.toFixed(2)} a month. Daily draft: ${settings.dailyEnabled ? "on" : "off"}.` };
}
