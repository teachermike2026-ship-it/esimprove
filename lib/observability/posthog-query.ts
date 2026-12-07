/**
 * Server-only PostHog query client used by the admin analytics dashboard.
 *
 * This module reads `POSTHOG_PERSONAL_API_KEY`, which is a privileged secret.
 * Never import it from a Client Component and never expose the key through a
 * `NEXT_PUBLIC_*` variable. Queries built on top of it must only request
 * aggregated values; this client deliberately returns raw result rows so the
 * caller can enforce that contract.
 */

import type { EnvLike } from "./env";
import { DEFAULT_POSTHOG_HOST, normalizePostHogHost } from "./posthog-config";

export interface PostHogAdminConfig {
  enabled: boolean;
  apiHost: string;
  projectId: string;
  personalApiKey: string;
}

/**
 * PostHog's query API lives on the app host, not the ingestion host. For the
 * US/EU clouds that means replacing `.i.posthog.com` with `.posthog.com`.
 * Self-hosted installations can set `POSTHOG_API_HOST` explicitly.
 */
export function postHogApiHost(env: EnvLike = process.env): string {
  const explicit = env.POSTHOG_API_HOST?.trim();
  if (explicit) {
    try {
      const url = new URL(explicit);
      if (url.protocol !== "https:" || !url.hostname) return "";
      return url.origin;
    } catch {
      return "";
    }
  }

  const rawHost = env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  const ingestion = normalizePostHogHost(rawHost);
  // An explicitly configured but invalid host must fail closed instead of
  // silently querying a different region.
  if (rawHost && !ingestion) return "";

  const host = ingestion ?? DEFAULT_POSTHOG_HOST;
  if (host === "https://us.i.posthog.com") return "https://us.posthog.com";
  if (host === "https://eu.i.posthog.com") return "https://eu.posthog.com";
  return host;
}

export function postHogAdminConfig(env: EnvLike = process.env): PostHogAdminConfig {
  const personalApiKey = env.POSTHOG_PERSONAL_API_KEY?.trim() ?? "";
  const projectId = env.POSTHOG_PROJECT_ID?.trim() ?? "";
  const apiHost = postHogApiHost(env);
  return {
    enabled: Boolean(personalApiKey && /^\d+$/.test(projectId) && apiHost),
    apiHost,
    projectId,
    personalApiKey,
  };
}

/**
 * Lists the admin query settings that are missing or invalid, by variable name
 * only. Values are never included, so this is safe to render on the admin page.
 */
export function postHogAdminConfigProblems(env: EnvLike = process.env): string[] {
  const problems: string[] = [];
  const key = env.POSTHOG_PERSONAL_API_KEY?.trim() ?? "";
  const projectId = env.POSTHOG_PROJECT_ID?.trim() ?? "";

  if (!key) problems.push("POSTHOG_PERSONAL_API_KEY is not set");
  else if (key.startsWith("phc_")) {
    problems.push(
      "POSTHOG_PERSONAL_API_KEY looks like a project key (phc_…); it must be a personal API key (phx_…)",
    );
  }
  if (!projectId) problems.push("POSTHOG_PROJECT_ID is not set");
  else if (!/^\d+$/.test(projectId)) {
    problems.push("POSTHOG_PROJECT_ID must be the numeric project ID");
  }
  if (!postHogApiHost(env)) {
    problems.push(
      env.POSTHOG_API_HOST?.trim()
        ? "POSTHOG_API_HOST must be an https:// URL"
        : "NEXT_PUBLIC_POSTHOG_HOST must be an https:// URL",
    );
  }
  return problems;
}

export type PostHogQueryFailureReason =
  | "not_configured"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limited"
  | "timeout"
  | "network_error"
  | "request_failed"
  | "invalid_response";

export interface PostHogQueryFailure {
  ok: false;
  reason: PostHogQueryFailureReason;
  status?: number;
  /** PostHog's short error message (for example "Incorrect authentication credentials."). */
  detail?: string;
  /** For `not_configured`: which settings are missing or invalid (names only). */
  problems?: string[];
}

export type PostHogQueryResult = { ok: true; rows: unknown[][] } | PostHogQueryFailure;

function reasonForStatus(status: number): PostHogQueryFailureReason {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  return "request_failed";
}

/**
 * Extracts PostHog's error `detail` string from a failed response. Only this
 * short message is kept (PostHog error bodies are `{type, code, detail}`), with
 * control characters removed and a length cap, so no result data can leak.
 */
async function errorDetail(response: Response): Promise<string | undefined> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body?.detail !== "string") return undefined;
    const clean = body.detail.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
    return clean ? clean.slice(0, 200) : undefined;
  } catch {
    return undefined;
  }
}

export interface PostHogQueryOptions {
  env?: EnvLike;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** A short label stored with the query in PostHog for debugging. */
  name?: string;
}

/**
 * Runs one HogQL query against the configured PostHog project. Errors are
 * reduced to a reason/status so a caller never renders an upstream response
 * body (which could contain data outside the aggregate being requested).
 */
export async function runPostHogQuery(
  query: string,
  options: PostHogQueryOptions = {},
): Promise<PostHogQueryResult> {
  const config = postHogAdminConfig(options.env);
  if (!config.enabled) {
    return {
      ok: false,
      reason: "not_configured",
      problems: postHogAdminConfigProblems(options.env),
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  // The admin page runs nine aggregate queries in parallel. A cold PostHog
  // project can take ~10s to answer the first request, so 8s produced false
  // "unavailable" states. 15s leaves headroom without hanging a failed page.
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);

  try {
    const response = await fetchImpl(
      `${config.apiHost}/api/projects/${encodeURIComponent(config.projectId)}/query/`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${config.personalApiKey}`,
        },
        body: JSON.stringify({
          query: { kind: "HogQLQuery", query },
          name: options.name ?? "esimprove admin analytics",
        }),
        cache: "no-store",
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      const detail = await errorDetail(response);
      return {
        ok: false,
        reason: reasonForStatus(response.status),
        status: response.status,
        ...(detail ? { detail } : {}),
      };
    }

    let body: { results?: unknown };
    try {
      body = (await response.json()) as { results?: unknown };
    } catch {
      return { ok: false, reason: "invalid_response", status: response.status };
    }
    if (!Array.isArray(body?.results)) {
      return { ok: false, reason: "invalid_response", status: response.status };
    }

    return {
      ok: true,
      rows: body.results.map((row) => (Array.isArray(row) ? row : [row])),
    };
  } catch (error) {
    if (controller.signal.aborted) return { ok: false, reason: "timeout" };
    const message = error instanceof Error ? error.message.slice(0, 200) : undefined;
    return { ok: false, reason: "network_error", ...(message ? { detail: message } : {}) };
  } finally {
    clearTimeout(timer);
  }
}
