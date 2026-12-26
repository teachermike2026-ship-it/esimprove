/**
 * The one place that talks to Claude. Used by the Netlify background function
 * (netlify/functions/ai-agent-worker.ts), so it must not import app code (`@/…`).
 *
 * Server only: the key comes from ANTHROPIC_API_KEY and is never returned.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

export const AGENT_MODEL = "claude-opus-5-6";
export const AGENT_MODEL_NAME = "Claude Opus 5.6";

/** US dollars per million tokens (platform.claude.com pricing page, checked 26 December 2026). */
export const AGENT_PRICES = { input: 4, output: 20, cacheWrite5m: 5, cacheWrite1h: 8, cacheRead: 0.2 } as const;

/** Netlify stops a background function after 15 minutes; leave time to save the result. */
const CLAUDE_TIMEOUT_MS = 12 * 60 * 1000;

export const articleSchema = z.object({
  title: z.string(),
  slug: z.string(),
  excerpt: z.string(),
  seoTitle: z.string(),
  metaDescription: z.string(),
  countrySlug: z.string(),
  bodyHtml: z.string(),
  faq: z.array(z.object({ question: z.string(), answer: z.string() })),
  changes: z.array(z.string()),
});
export type AgentArticle = z.infer<typeof articleSchema>;

export const keywordsSchema = z.object({
  keywords: z.array(
    z.object({ keyword: z.string(), titleIdea: z.string(), countrySlug: z.string(), why: z.string() }),
  ),
});
export type AgentKeywords = z.infer<typeof keywordsSchema>;

/** Without the SDK's own `parse`: that throws on a cut-off answer and hides what the call cost. */
function outputFormat(schema: z.ZodType) {
  const { type, schema: json } = zodOutputFormat(schema);
  return { type, schema: json };
}

const SCHEMAS = { article: articleSchema, keywords: keywordsSchema } as const;

export interface AgentRequest {
  output: keyof typeof SCHEMAS;
  system: string;
  user: string;
  maxTokens: number;
}

export interface AgentUsage {
  inputTokens: number;
  outputTokens: number;
  cacheWrite5mTokens: number;
  cacheWrite1hTokens: number;
  cacheReadTokens: number;
}

export type AgentOutcome =
  /** `usage` null means the call may have been billed but the amount is unknown. */
  | { ok: true; text: string; usage: AgentUsage }
  | { ok: false; error: string; usage: AgentUsage | null; billed: boolean };

/** Millionths of a US dollar: tokens × dollars per million tokens. */
export function costMicroUsd(usage: AgentUsage): number {
  return Math.ceil(
    usage.inputTokens * AGENT_PRICES.input +
      usage.outputTokens * AGENT_PRICES.output +
      usage.cacheWrite5mTokens * AGENT_PRICES.cacheWrite5m +
      usage.cacheWrite1hTokens * AGENT_PRICES.cacheWrite1h +
      usage.cacheReadTokens * AGENT_PRICES.cacheRead,
  );
}

/**
 * The most a request can cost: every UTF-8 byte counted as a token (a token is
 * never less than one byte), room for the schema, and the full reply length.
 */
export function maxCostMicroUsd(request: AgentRequest): number {
  const inputTokens = Buffer.byteLength(request.system + request.user, "utf8") + 3_000;
  return costMicroUsd({
    inputTokens,
    outputTokens: request.maxTokens,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    cacheReadTokens: 0,
  });
}

function usageOf(usage: Anthropic.Usage): AgentUsage {
  const write1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheWrite5mTokens: Math.max(0, (usage.cache_creation_input_tokens ?? 0) - write1h),
    cacheWrite1hTokens: write1h,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
  };
}

/** Plain-English reason, without anything from the request or the key. */
function failure(error: unknown): { error: string; billed: boolean } {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return { error: "Claude refused the key. Check ANTHROPIC_API_KEY in Netlify.", billed: false };
  }
  if (error instanceof Anthropic.RateLimitError) {
    return { error: "Claude is busy (rate limit). Try again in a few minutes.", billed: false };
  }
  if (error instanceof Anthropic.BadRequestError) {
    return {
      error: "Claude did not accept the request. Check that your Claude Console account has credit under Billing.",
      billed: false,
    };
  }
  if (error instanceof Anthropic.APIError && typeof error.status === "number") {
    return { error: `Claude had a problem (error ${error.status}). Try again later.`, billed: false };
  }
  // No status: the connection broke or timed out, possibly after Claude had started writing.
  return { error: "The connection to Claude broke before the job was finished. Try again.", billed: true };
}

const STOP_ERRORS: Record<string, string> = {
  max_tokens: "The answer was too long and was cut off. Try a narrower topic.",
  refusal: "Claude declined this request. Try another topic.",
  schema_enforcement_failed: "Claude's answer was not in the right form. Try again.",
};

export async function askClaude(
  request: AgentRequest,
  options: { apiKey: string; fetch?: typeof fetch },
): Promise<AgentOutcome> {
  try {
    // No automatic retries: a repeated call could cost more than the job reserved.
    const client = new Anthropic({ apiKey: options.apiKey, maxRetries: 0, ...(options.fetch ? { fetch: options.fetch } : {}) });
    const message = await client.messages
      .stream(
        {
          model: AGENT_MODEL,
          max_tokens: request.maxTokens,
          system: request.system,
          messages: [{ role: "user", content: request.user }],
          output_config: { effort: "medium", format: outputFormat(SCHEMAS[request.output]) },
        },
        { signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS) },
      )
      .finalMessage();
    const usage = usageOf(message.usage);
    if (message.stop_reason !== "end_turn") {
      return {
        ok: false,
        error: STOP_ERRORS[message.stop_reason ?? ""] ?? "Claude stopped before the answer was complete. Try again.",
        usage,
        billed: true,
      };
    }
    const text = message.content.filter((block) => block.type === "text").at(-1)?.text ?? "";
    return { ok: true, text, usage };
  } catch (error) {
    return { ok: false, usage: null, ...failure(error) };
  }
}
