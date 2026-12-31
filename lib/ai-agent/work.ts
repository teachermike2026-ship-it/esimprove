/** Does one prepared task: a free website check, or a request to Claude. No app imports (`@/…`): the Netlify worker uses it. */
import { runAgentRequest, type AgentOutcome, type AgentRequest } from "./claude";
import { checkSite, type SiteCheckTask } from "./site-check";

export type AgentTask = AgentRequest | SiteCheckTask;

const FREE = { inputTokens: 0, outputTokens: 0, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: 0 };

export async function runAgentTask(task: AgentTask, apiKey: string | undefined): Promise<AgentOutcome> {
  if (task.output === "site") {
    try {
      return { ok: true, text: JSON.stringify(await checkSite(task)), usage: FREE };
    } catch {
      return { ok: false, error: "The website check could not be finished. Try again.", usage: FREE, billed: false };
    }
  }
  if (!apiKey) return { ok: false, error: "ANTHROPIC_API_KEY is missing in Netlify.", usage: null, billed: false };
  return runAgentRequest(task, { apiKey });
}
