import { after } from "next/server";
import { internalJobSecret, isDeployed } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { runAgentJobHere } from "./run";

/**
 * Starts the worker for a queued job. On Netlify that is a background function
 * (up to 15 minutes; a page request is stopped much sooner). It answers 202 at
 * once. On a local computer the same work runs after the response.
 */
export async function dispatchAgentJob(jobId: string): Promise<void> {
  if (!isDeployed) {
    after(async () => runAgentJobHere(await getDb(), jobId));
    return;
  }
  const base = process.env.URL ?? process.env.APP_URL;
  if (!base) throw new Error("Site URL is not configured");
  const response = await fetch(new URL("/.netlify/functions/ai-agent-worker", base), {
    method: "POST",
    headers: { "content-type": "application/json", "x-internal-job-secret": internalJobSecret() },
    body: JSON.stringify({ jobId }),
    signal: AbortSignal.timeout(8_000),
  });
  if (response.status !== 202) throw new Error("Worker did not accept the job");
}
