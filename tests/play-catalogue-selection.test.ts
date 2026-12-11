import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { CatalogPlan } from "@/lib/play-billing/catalog";
import {
  createPlayCatalogClient,
  type PlayCatalogClient,
  type PlayOneTimeProduct,
  type PlayPriceConversion,
  type PlayPurchaseOptionRef,
} from "@/lib/play-billing/google-api";
import { applyPlaySync, buildOneTimeProduct, planPlaySync } from "@/lib/play-billing/one-time-products";
import { isInPlayCatalogue, playCatalogueProductIds } from "@/lib/play-billing/play-catalogue";
import { PLAY_CATALOGUE_LIMIT, PLAY_COUNTRY_RANKING, planAreaCode, selectPlayCatalogue } from "@/lib/play-billing/selection";

function plan(slug: string, cents = 509): CatalogPlan {
  return { slug, name: `${slug} plan`, priceMinor: cents, currency: "USD", status: "published", costMinor: 100 };
}

function conversionFor(cents: number): PlayPriceConversion {
  const money = { currencyCode: "USD", units: String(Math.floor(cents / 100)), nanos: (cents % 100) * 10_000_000 };
  return { regionPrices: { US: money }, usdPrice: money, eurPrice: { ...money, currencyCode: "EUR" }, regionsVersion: "2025/03" };
}

function stored(slug: string): PlayOneTimeProduct {
  const product = buildOneTimeProduct(plan(slug), slug.replace(/-/g, "_"), conversionFor(509), "esimprove.app");
  product.purchaseOptions[0]!.state = "ACTIVE";
  return product;
}

class FakeCatalog implements PlayCatalogClient {
  readonly packageName = "esimprove.app";
  calls: string[] = [];
  deleted: string[] = [];
  failDelete = false;
  async listOneTimeProducts() {
    return [];
  }
  async convertRegionPrices() {
    this.calls.push("convert");
    return conversionFor(509);
  }
  async upsertOneTimeProducts(products: PlayOneTimeProduct[]) {
    this.calls.push(`upsert:${products.length}`);
    return products;
  }
  async setPurchaseOptionStates(refs: PlayPurchaseOptionRef[], state: "active" | "inactive") {
    this.calls.push(`${state}:${refs.length}`);
  }
  async deleteOneTimeProducts(ids: string[]) {
    if (this.failDelete) throw Object.assign(new Error("Play Developer API returned 400: cannot delete"), { status: 400 });
    this.calls.push(`delete:${ids.length}`);
    this.deleted.push(...ids);
  }
}

describe("Play catalogue selection by tourist arrivals", () => {
  it("reads the area code from the slug", () => {
    expect(planAreaCode("esim-fr-3-30")).toBe("fr");
    expect(planAreaCode("esim-aukus-1-30")).toBe("aukus");
  });

  it("takes ALL plans of each country in ranking order and stops at the first that does not fit", () => {
    const plans = [plan("esim-fr-1"), plan("esim-fr-2"), plan("esim-es-1"), plan("esim-es-2"), plan("esim-es-3"), plan("esim-us-1")];
    const result = selectPlayCatalogue(plans, { limit: 4, ranking: ["fr", "es", "us"], regional: [] });
    expect(result.countries).toEqual([{ code: "fr", plans: 2 }]);
    expect(result.stoppedAt).toBe("es");
    expect(result.slugs).toEqual(["esim-fr-1", "esim-fr-2"]);
  });

  it("adds a regional group only when all of its plans fit", () => {
    const plans = [plan("esim-fr-1"), plan("esim-eu-30-1"), plan("esim-eu-30-2"), plan("esim-aukus-1")];
    const result = selectPlayCatalogue(plans, { limit: 2, ranking: ["fr"], regional: ["eu", "aukus"] });
    expect(result.regional).toEqual([{ code: "aukus", plans: 1 }]);
    expect(result.slugs).toEqual(["esim-aukus-1", "esim-fr-1"]);
  });

  it("ignores plans that are not for sale", () => {
    const result = selectPlayCatalogue([{ slug: "esim-fr-1", status: "archived" }], { ranking: ["fr"], regional: [] });
    expect(result.slugs).toEqual([]);
  });

  it("ranks France, Spain and the United States first and defaults to 1,000", () => {
    expect(PLAY_COUNTRY_RANKING.slice(0, 3)).toEqual(["fr", "es", "us"]);
    expect(PLAY_CATALOGUE_LIMIT).toBe(1000);
  });

  it("ships a catalogue file of at most 1,000 valid product IDs", () => {
    const ids = playCatalogueProductIds();
    expect(ids.size).toBeGreaterThan(0);
    expect(ids.size).toBeLessThanOrEqual(1000);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9][a-z0-9_.]*$/);
    expect(isInPlayCatalogue("esim_fr_3_30")).toBe(ids.has("esim_fr_3_30"));
    expect(isInPlayCatalogue("not_a_product")).toBe(false);
  });
});

describe("sync with a catalogue", () => {
  const catalogue = new Set(["esim_fr_1", "esim_fr_2"]);

  it("syncs only catalogue plans and lists the rest", () => {
    const result = planPlaySync([plan("esim-fr-1"), plan("esim-fr-2"), plan("esim-ad-1")], [], { catalogue });
    expect(result.upserts.map((u) => u.productId)).toEqual(["esim_fr_1", "esim_fr_2"]);
    expect(result.notInCatalogue).toBe(1);
    expect(result.delete).toBeUndefined();
  });

  it("plans deletion of products outside the catalogue only when asked", () => {
    const existing = [stored("esim-fr-1"), stored("esim-ad-1"), stored("esim-ad-2")];
    expect(planPlaySync([plan("esim-fr-1")], existing, { catalogue }).delete).toBeUndefined();
    const result = planPlaySync([plan("esim-fr-1")], existing, { catalogue, deleteUnlisted: true });
    expect(result.delete).toEqual([
      { productId: "esim_ad_1", purchaseOptionId: "buy" },
      { productId: "esim_ad_2", purchaseOptionId: "buy" },
    ]);
  });

  it("deactivates and deletes BEFORE creating anything", async () => {
    const client = new FakeCatalog();
    const existing = [stored("esim-ad-1")];
    const syncPlan = planPlaySync([plan("esim-fr-1")], existing, { catalogue, deleteUnlisted: true });
    const report = await applyPlaySync(syncPlan, { client, existing: new Map(), sleep: async () => {}, pauseMs: 0 });
    expect(client.calls.slice(0, 2)).toEqual(["inactive:1", "delete:1"]);
    expect(client.calls).toContain("upsert:1");
    expect(client.calls.indexOf("delete:1")).toBeLessThan(client.calls.indexOf("upsert:1"));
    expect(report.deleted).toBe(1);
    expect(client.deleted).toEqual(["esim_ad_1"]);
  });

  it("creates nothing when a deletion fails", async () => {
    const client = new FakeCatalog();
    client.failDelete = true;
    const syncPlan = planPlaySync([plan("esim-fr-1")], [stored("esim-ad-1")], { catalogue, deleteUnlisted: true });
    const report = await applyPlaySync(syncPlan, { client, existing: new Map(), sleep: async () => {}, pauseMs: 0 });
    expect(report.failed.map((f) => f.productId)).toEqual(["esim_ad_1"]);
    expect(client.calls.some((c) => c.startsWith("upsert"))).toBe(false);
  });

  it("deletes in batches of at most 100", async () => {
    const client = new FakeCatalog();
    const existing = Array.from({ length: 150 }, (_, i) => stored(`esim-ad-${i}`));
    const syncPlan = planPlaySync([], existing, { catalogue, deleteUnlisted: true });
    const report = await applyPlaySync(syncPlan, { client, existing: new Map(), sleep: async () => {}, pauseMs: 0 });
    expect(client.calls.filter((c) => c.startsWith("delete"))).toEqual(["delete:100", "delete:50"]);
    expect(report.deleted).toBe(150);
  });
});

describe("Play catalogue client", () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const ENV = {
    GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify({
      type: "service_account",
      client_email: "play-sync@example-project.iam.gserviceaccount.com",
      private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    }),
  };

  function clientWith(reply: (url: string) => Response) {
    const calls: Array<{ method: string; url: string; body?: unknown }> = [];
    const fakeFetch = async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url, body: typeof init?.body === "string" && init.body.startsWith("{") ? JSON.parse(init.body) : undefined });
      if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "ya29.fake", expires_in: 3600 }));
      return reply(url);
    };
    return { client: createPlayCatalogClient({ env: ENV, fetch: fakeFetch })!, calls };
  }

  it("is unavailable without a key", () => {
    expect(createPlayCatalogClient({ env: { GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: "" } })).toBeNull();
  });

  it("deletes with batchDelete and accepts Google's empty reply", async () => {
    const { client, calls } = clientWith(() => new Response("", { status: 200 }));
    await expect(client.deleteOneTimeProducts!(["esim_ad_1_7", "esim_ad_2_15"])).resolves.toBeUndefined();
    const api = calls.filter((c) => !c.url.includes("oauth2"));
    expect(api.map((c) => `${c.method} ${c.url.split("/esimprove.app")[1]}`)).toEqual(["POST /oneTimeProducts:batchDelete"]);
    expect(api[0]!.body).toEqual({
      requests: [
        { packageName: "esimprove.app", productId: "esim_ad_1_7", latencyTolerance: "PRODUCT_UPDATE_LATENCY_TOLERANCE_LATENCY_TOLERANT" },
        { packageName: "esimprove.app", productId: "esim_ad_2_15", latencyTolerance: "PRODUCT_UPDATE_LATENCY_TOLERANCE_LATENCY_TOLERANT" },
      ],
    });
  });

  it("refuses more than 100 deletions per call", async () => {
    const { client } = clientWith(() => new Response(""));
    await expect(client.deleteOneTimeProducts!(Array.from({ length: 101 }, (_, i) => `p${i}`))).rejects.toThrow(/at most 100/);
  });

  it("includes Google's reason in API errors", async () => {
    const { client } = clientWith(() => new Response(JSON.stringify({ error: { message: "Product ID already in use." } }), { status: 400 }));
    await expect(client.deleteOneTimeProducts!(["esim_ad_1_7"])).rejects.toThrow("Play Developer API returned 400: Product ID already in use.");
  });
});

describe("play:sync and play:select script options", () => {
  const script = readFileSync(path.join(process.cwd(), "scripts", "play-billing-products.ts"), "utf8");
  const pkg = readFileSync(path.join(process.cwd(), "package.json"), "utf8");

  it("offers --catalogue, --delete-unlisted, --delete-limit and --delete-only", () => {
    for (const flag of ['"delete-unlisted"', '"delete-limit"', '"delete-only"', "args.catalogue"]) expect(script).toContain(flag);
    expect(script).toContain("--delete-unlisted needs --catalogue.");
  });

  it("has a select command and an npm script for it", () => {
    expect(script).toContain('command === "select"');
    expect(pkg).toContain('"play:select"');
  });
});
