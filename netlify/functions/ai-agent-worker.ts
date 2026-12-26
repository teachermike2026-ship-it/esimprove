/**
 * Netlify Background Function (up to 15 minutes): does one AI Agent job.
 *
 * 1. Takes the job from this site's protected endpoint (only once: a second
 *    call for the same job gets nothing, so Netlify's own retries cost nothing).
 * 2. Asks Claude.
 * 3. Hands the answer and the token count back. The site records the cost and
 *    saves the article as a draft. Nothing here can publish.
 *
 * Required Netlify environment variables: ANTHROPIC_API_KEY, INTERNAL_JOB_SECRET.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { askClaude, type AgentOutcome, type AgentRequest } from "../../lib/ai-agent/claude";

const digest = (value: string) => createHash("sha256").update(value).digest();

export default async function aiAgentWorker(request: Request): Promise<void> {
  const siteUrl = process.env.URL ?? process.env.APP_URL;
  const secret = process.env.INTERNAL_JOB_SECRET;
  const given = request.headers.get("x-internal-job-secret");
  if (!siteUrl || !secret || !given || !timingSafeEqual(digest(given), digest(secret))) {
    console.error("ai-agent-worker: not configured or not authorized");
    return;
  }
  const { jobId } = (await request.json().catch(() => ({}))) as { jobId?: string };
  if (typeof jobId !== "string") return;

  const call = (body: unknown) =>
    fetch(new URL("/api/jobs/ai-agent", siteUrl), {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-job-secret": secret },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });

  let agentRequest: AgentRequest | null;
  try {
    const response = await call({ action: "claim", jobId });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    agentRequest = ((await response.json()) as { request: AgentRequest | null }).request;
  } catch (error) {
    console.error("ai-agent-worker: the job could not be taken", error instanceof Error ? error.message : "");
    return;
  }
  if (!agentRequest) return;

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const outcome: AgentOutcome = apiKey
    ? await askClaude(agentRequest, { apiKey })
    : { ok: false, error: "ANTHROPIC_API_KEY is missing in Netlify.", usage: null, billed: false };

  // The answer is paid for: try a few times to hand it in. Handing it in twice is harmless.
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await call({ action: "complete", jobId, outcome });
      if (response.ok) return;
      console.error(`ai-agent-worker: saving returned HTTP ${response.status}`);
    } catch {
      console.error("ai-agent-worker: the site could not be reached");
    }
    await new Promise((resolve) => setTimeout(resolve, attempt * 3_000));
  }
}

export const config = { background: true };
