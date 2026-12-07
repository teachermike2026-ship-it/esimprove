import { describe, expect, it, vi } from "vitest";
import {
  getPostHogAnalytics,
  humanizePostHogPath,
  resolvePostHogRange,
} from "@/lib/observability/posthog-admin-analytics";
import {
  postHogAdminConfig,
  postHogAdminConfigProblems,
  postHogApiHost,
  runPostHogQuery,
} from "@/lib/observability/posthog-query";

const env = {
  POSTHOG_PERSONAL_API_KEY: "phx_server_secret",
  POSTHOG_PROJECT_ID: "784190",
  NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com",
};

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body,
  } as unknown as Response;
}

function queryName(init?: RequestInit): string {
  const body = JSON.parse(String(init?.body)) as { name?: string };
  return body.name ?? "";
}

describe("PostHog admin configuration", () => {
  it("derives the query host from the ingestion host", () => {
    expect(postHogApiHost({})).toBe("https://us.posthog.com");
    expect(
      postHogApiHost({ NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com" }),
    ).toBe("https://eu.posthog.com");
    expect(
      postHogApiHost({
        NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
        POSTHOG_API_HOST: "https://ph.example.com/ingest",
      }),
    ).toBe("https://ph.example.com");
  });

  it("fails closed for invalid hosts", () => {
    expect(
      postHogApiHost({ NEXT_PUBLIC_POSTHOG_HOST: "http://us.i.posthog.com" }),
    ).toBe("");
    expect(postHogApiHost({ POSTHOG_API_HOST: "http://insecure.example.com" })).toBe("");
    expect(postHogApiHost({ POSTHOG_API_HOST: "not a url" })).toBe("");
  });

  it("requires a key, a numeric project id and an HTTPS host", () => {
    expect(postHogAdminConfig({})).toMatchObject({ enabled: false });
    expect(
      postHogAdminConfig({
        POSTHOG_PERSONAL_API_KEY: "phx_server_secret",
        POSTHOG_PROJECT_ID: "project-784190",
      }),
    ).toMatchObject({ enabled: false });
    expect(postHogAdminConfig(env)).toMatchObject({
      enabled: true,
      apiHost: "https://us.posthog.com",
      projectId: "784190",
    });
  });
});

describe("runPostHogQuery", () => {
  it("does not call PostHog when the server credentials are missing", async () => {
    const fetchImpl = vi.fn();
    const result = await runPostHogQuery("SELECT 1", {
      env: {},
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({
      ok: false,
      reason: "not_configured",
      problems: ["POSTHOG_PERSONAL_API_KEY is not set", "POSTHOG_PROJECT_ID is not set"],
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("names misconfigured settings without revealing values", () => {
    const problems = postHogAdminConfigProblems({
      POSTHOG_PERSONAL_API_KEY: "phc_public_project_key",
      POSTHOG_PROJECT_ID: "project-1",
      POSTHOG_API_HOST: "http://insecure.example.com",
    });
    expect(problems).toEqual([
      "POSTHOG_PERSONAL_API_KEY looks like a project key (phc_…); it must be a personal API key (phx_…)",
      "POSTHOG_PROJECT_ID must be the numeric project ID",
      "POSTHOG_API_HOST must be an https:// URL",
    ]);
    expect(problems.join(" ")).not.toContain("phc_public_project_key");
    expect(postHogAdminConfigProblems(env)).toEqual([]);
  });

  it("posts a HogQL query with bearer auth and maps result rows", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      expect(_url).toBe("https://us.posthog.com/api/projects/784190/query/");
      expect((init?.headers as Record<string, string>).authorization).toBe(
        "Bearer phx_server_secret",
      );
      expect(queryName(init)).toBe("test query");
      return jsonResponse({ results: [[1, "FR"], [2]] });
    });

    const result = await runPostHogQuery("SELECT 1", {
      env,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      name: "test query",
    });

    expect(result).toEqual({
      ok: true,
      rows: [
        [1, "FR"],
        [2],
      ],
    });
  });

  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
    [404, "not_found"],
    [429, "rate_limited"],
    [500, "request_failed"],
  ] as const)("maps HTTP %i to %s with PostHog's detail", async (status, reason) => {
    const failed = await runPostHogQuery("SELECT 1", {
      env,
      fetchImpl: (async () =>
        jsonResponse({ type: "authentication_error", detail: "denied\nnow" }, false, status)) as unknown as typeof fetch,
    });
    expect(failed).toEqual({ ok: false, reason, status, detail: "denied now" });
  });

  it("omits the detail when the error body is not JSON and caps its length", async () => {
    const noJson = await runPostHogQuery("SELECT 1", {
      env,
      fetchImpl: (async () =>
        ({ ok: false, status: 502, json: async () => { throw new Error("html"); } }) as unknown as Response) as unknown as typeof fetch,
    });
    expect(noJson).toEqual({ ok: false, reason: "request_failed", status: 502 });

    const long = await runPostHogQuery("SELECT 1", {
      env,
      fetchImpl: (async () => jsonResponse({ detail: "x".repeat(500) }, false, 403)) as unknown as typeof fetch,
    });
    expect(!long.ok && long.detail?.length).toBe(200);
  });

  it("reports invalid bodies and network errors separately", async () => {
    const invalid = await runPostHogQuery("SELECT 1", {
      env,
      fetchImpl: (async () => jsonResponse({ results: "nope" })) as unknown as typeof fetch,
    });
    expect(invalid).toEqual({ ok: false, reason: "invalid_response", status: 200 });

    const network = await runPostHogQuery("SELECT 1", {
      env,
      fetchImpl: (async () => {
        throw new TypeError("fetch failed");
      }) as unknown as typeof fetch,
    });
    expect(network).toEqual({ ok: false, reason: "network_error", detail: "fetch failed" });
  });

  it("aborts a slow request instead of hanging the dashboard", async () => {
    const fetchImpl = ((_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      })) as unknown as typeof fetch;

    const result = await runPostHogQuery("SELECT 1", {
      env,
      fetchImpl,
      timeoutMs: 5,
    });
    expect(result).toEqual({ ok: false, reason: "timeout" });
  });
});

describe("PostHog ranges", () => {
  const now = new Date("2026-12-02T12:34:56.000Z");

  it("supports 24h, 7d, 30d and 90d with the right buckets", () => {
    expect(resolvePostHogRange("24h", now)).toMatchObject({
      key: "24h",
      days: 1,
      hours: 24,
      bucket: "hour",
    });
    expect(resolvePostHogRange("7d", now)).toMatchObject({
      key: "7d",
      days: 7,
      bucket: "day",
    });
    expect(resolvePostHogRange("30d", now)).toMatchObject({ key: "30d", days: 30 });
    expect(resolvePostHogRange("90d", now)).toMatchObject({ key: "90d", days: 90 });
    expect(resolvePostHogRange("nonsense", now).key).toBe("7d");
    expect(resolvePostHogRange("24h", now).from.toISOString()).toBe(
      "2026-12-01T12:34:56.000Z",
    );
  });
});

describe("getPostHogAnalytics", () => {
  it("maps aggregate rows, fills trend buckets and calculates funnel rates", async () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    const range = resolvePostHogRange("7d", now);
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const name = queryName(init);
      const rows: unknown[][] =
        name.includes("overview")
          ? [[3, 10, 25]]
          : name.includes("trend")
            ? [["2026-12-01", 2, 4]]
            : name.includes("countries")
              ? [["FR", 2, 6]]
              : name.includes("sources")
                ? [["google.com", 1, 3]]
                : name.includes("pages")
                  ? [["/plans/france", 2, 5]]
                  : name.includes("destinations")
                    ? [["/destinations/france", 2, 4]]
                    : name.includes("plans")
                      ? [["/plans/france-10gb", 1, 3]]
                      : name.includes("commerce")
                        ? [
                            ["cart_item_added", 4, 2],
                            ["checkout_started", 3, 2],
                            ["payment_successful", 2, 1],
                            ["payment_failed", 1, 1],
                          ]
                        : [
                            ["$pageview", 3],
                            ["destination_viewed", 2],
                            ["plan_viewed", 2],
                            ["cart_item_added", 2],
                            ["checkout_started", 1],
                            ["payment_successful", 1],
                          ];
      return jsonResponse({ results: rows });
    });

    const result = await getPostHogAnalytics(range, {
      env,
      now,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const data = result.data;
    expect(data.overview).toEqual({ visitors: 3, pageViews: 10, events: 25 });
    expect(data.trend).toHaveLength(7);
    expect(data.trend.find((point) => point.bucket === "2026-12-01")).toEqual({
      bucket: "2026-12-01",
      visitors: 2,
      pageViews: 4,
    });
    expect(data.trend.find((point) => point.bucket === "2026-11-26")).toEqual({
      bucket: "2026-11-26",
      visitors: 0,
      pageViews: 0,
    });
    expect(data.countries[0]).toMatchObject({ label: "FR", visitors: 2, percentage: 66.7 });
    expect(data.sources[0]).toMatchObject({ label: "google.com", visitors: 1 });
    expect(data.pages[0]).toMatchObject({ label: "/plans/france", pageViews: 5 });
    expect(data.destinations[0].label).toBe("France");
    expect(data.plans[0].label).toBe("France 10gb");
    expect(data.commerce.addToCart).toEqual({ events: 4, visitors: 2 });
    expect(data.commerce.checkoutStarted).toEqual({ events: 3, visitors: 2 });
    expect(data.commerce.paymentSuccessful).toEqual({ events: 2, visitors: 1 });
    expect(data.commerce.paymentFailed).toEqual({ events: 1, visitors: 1 });

    const payment = data.funnel.find((stage) => stage.key === "payment_successful");
    expect(payment).toMatchObject({ visitors: 1, fromPrevious: 100, fromFirst: 33.3 });
    expect(data.funnel[0]).toMatchObject({ key: "$pageview", visitors: 3, fromPrevious: null });
  });

  it("returns not_configured without making requests", async () => {
    const fetchImpl = vi.fn();
    const result = await getPostHogAnalytics(resolvePostHogRange("7d"), {
      env: {},
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toMatchObject({ ok: false, reason: "not_configured" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("fails the whole report when one aggregate query fails", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (queryName(init).includes("countries")) {
        return jsonResponse({ detail: "unavailable" }, false, 503);
      }
      return jsonResponse({ results: [] });
    });

    const result = await getPostHogAnalytics(resolvePostHogRange("7d"), {
      env,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: false, reason: "request_failed", status: 503, detail: "unavailable" });
  });

  it("only asks for aggregated columns and never selects person data", async () => {
    const queries: string[] = [];
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { query: { query: string } };
      queries.push(body.query.query);
      return jsonResponse({ results: [] });
    });

    await getPostHogAnalytics(resolvePostHogRange("7d"), {
      env,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(queries.length).toBeGreaterThan(0);
    for (const query of queries) {
      expect(query).not.toMatch(/person|email|\$ip|distinct_id\s*(?:,|FROM)/i);
      expect(query).not.toContain("SELECT *");
    }
  });
});

describe("humanizePostHogPath", () => {
  it("removes locale, query and fragment and produces a label", () => {
    expect(humanizePostHogPath("/en/destinations/france?utm=1#plans")).toBe("France");
    expect(humanizePostHogPath("/plans/france-10gb")).toBe("France 10gb");
    expect(humanizePostHogPath("/")).toBe("Home");
  });
});
