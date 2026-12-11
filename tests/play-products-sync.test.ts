import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { CatalogPlan } from "@/lib/play-billing/catalog";
import {
  PLAY_BATCH_LIMIT,
  createPlayCatalogClient,
  type PlayCatalogClient,
  type PlayMoney,
  type PlayOneTimeProduct,
  type PlayPriceConversion,
  type PlayPurchaseOptionRef,
} from "@/lib/play-billing/google-api";
import {
  BUY_OPTION_ID,
  applyPlaySync,
  buildOneTimeProduct,
  moneyToMicros,
  planPlaySync,
  toCatalogProduct,
  usdMoney,
} from "@/lib/play-billing/one-time-products";

/**
 * Creating every plan as a Google Play one-time product through the Play
 * Developer API (play:sync). Fakes only: nothing here calls Google.
 */

const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const ENV = {
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify({
    type: "service_account",
    client_email: "play-sync@example-project.iam.gserviceaccount.com",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  }),
};
const BASE = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/esimprove.app";

const plan = (slug: string, priceMinor: number, status = "published"): CatalogPlan => ({
  slug,
  name: `${slug.toUpperCase()} plan`,
  priceMinor,
  currency: "USD",
  status,
});

function conversionFor(cents: number): PlayPriceConversion {
  return {
    regionPrices: { US: usdMoney(cents), MA: { currencyCode: "MAD", units: String(Math.round(cents / 10)), nanos: 0 } },
    usdPrice: usdMoney(cents),
    eurPrice: { currencyCode: "EUR", units: "1", nanos: 890_000_000 },
    regionsVersion: "2022/02",
  };
}

function storedProduct(productId: string, cents: number, state = "ACTIVE", planForListing?: CatalogPlan): PlayOneTimeProduct {
  const built = buildOneTimeProduct(planForListing ?? plan(productId.replace(/_/g, "-"), cents), productId, conversionFor(cents), "esimprove.app");
  built.purchaseOptions[0]!.state = state;
  return built;
}

class FakeCatalog implements PlayCatalogClient {
  readonly packageName = "esimprove.app";
  products = new Map<string, PlayOneTimeProduct>();
  conversions: number[] = [];
  upsertBatches: number[] = [];
  stateCalls: Array<{ refs: PlayPurchaseOptionRef[]; state: string }> = [];
  failNextUpserts = 0;
  async listOneTimeProducts() {
    return [...this.products.values()];
  }
  async convertRegionPrices(price: PlayMoney) {
    const cents = moneyToMicros(price)! / 10_000;
    this.conversions.push(cents);
    return conversionFor(cents);
  }
  versions: string[] = [];
  async upsertOneTimeProducts(products: PlayOneTimeProduct[], version: string) {
    this.versions.push(version);
    if (this.failNextUpserts > 0) {
      this.failNextUpserts -= 1;
      throw Object.assign(new Error("Play Developer API returned 503"), { status: 503 });
    }
    expect(products.length).toBeLessThanOrEqual(PLAY_BATCH_LIMIT);
    this.upsertBatches.push(products.length);
    return products.map((product) => {
      const previous = this.products.get(product.productId);
      const saved = structuredClone(product);
      saved.purchaseOptions[0]!.state = previous ? sellingState(previous) : "DRAFT";
      this.products.set(product.productId, saved);
      return saved;
    });
  }
  async setPurchaseOptionStates(refs: PlayPurchaseOptionRef[], state: "active" | "inactive") {
    expect(refs.length).toBeLessThanOrEqual(PLAY_BATCH_LIMIT);
    this.stateCalls.push({ refs, state });
    for (const ref of refs) {
      const option = this.products.get(ref.productId)?.purchaseOptions.find((o) => o.purchaseOptionId === ref.purchaseOptionId);
      if (option) option.state = state === "active" ? "ACTIVE" : "INACTIVE";
    }
  }
}
const sellingState = (product: PlayOneTimeProduct) => product.purchaseOptions.find((o) => o.purchaseOptionId === BUY_OPTION_ID)?.state;
const noSleep = async () => {};

describe("money and product shape", () => {
  it("converts cents to Google's Money and back", () => {
    expect(usdMoney(209)).toEqual({ currencyCode: "USD", units: "2", nanos: 90_000_000 });
    expect(usdMoney(1100)).toEqual({ currencyCode: "USD", units: "11", nanos: 0 });
    expect(moneyToMicros(usdMoney(3409))).toBe(34_090_000);
    expect(moneyToMicros(undefined)).toBeNull();
  });

  it("builds one legacy-compatible 'buy' option priced for every region Google converted", () => {
    const product = buildOneTimeProduct(plan("esim-fr-3-30", 509), "esim_fr_3_30", conversionFor(509), "esimprove.app");
    expect(product.productId).toBe("esim_fr_3_30");
    expect(product.listings).toEqual([
      { languageCode: "en-US", title: "ESIM-FR-3-30 plan eSIM", description: expect.stringContaining("Data-only eSIM") },
    ]);
    const [buy] = product.purchaseOptions;
    expect(buy!.purchaseOptionId).toBe("buy");
    expect(buy!.buyOption).toEqual({ legacyCompatible: true, multiQuantityEnabled: false });
    expect(buy!.regionalPricingAndAvailabilityConfigs!.map((c) => [c.regionCode, c.availability])).toEqual([
      ["MA", "AVAILABLE"],
      ["US", "AVAILABLE"],
    ]);
    expect(buy!.newRegionsConfig).toMatchObject({ usdPrice: usdMoney(509), availability: "AVAILABLE" });
    expect(buy).not.toHaveProperty("state"); // output-only field is never sent
  });

  it("keeps purchase options added by hand, without a second legacy-compatible option", () => {
    const existing = storedProduct("esim_fr_3_30", 509);
    existing.purchaseOptions.push({ purchaseOptionId: "promo", state: "ACTIVE", buyOption: { legacyCompatible: true } });
    const product = buildOneTimeProduct(plan("esim-fr-3-30", 609), "esim_fr_3_30", conversionFor(609), "esimprove.app", existing);
    expect(product.purchaseOptions.map((o) => o.purchaseOptionId)).toEqual(["buy", "promo"]);
    expect(product.purchaseOptions[1]).toEqual({ purchaseOptionId: "promo", buyOption: { legacyCompatible: false } });
  });

  it("reports Play products in the shape of the difference check", () => {
    expect(toCatalogProduct(storedProduct("esim_fr_3_30", 509))).toEqual({ productId: "esim_fr_3_30", status: "active", priceMicros: 5_090_000, currency: "USD" });
    expect(toCatalogProduct(storedProduct("esim_fr_3_30", 509, "DRAFT")).status).toBe("inactive");
  });
});

describe("planning the sync", () => {
  const plans = [plan("esim-fr-3-30", 509), plan("esim-us-3-30", 609), plan("esim-tr-3-30", 409), plan("esim-de-1-7", 209, "archived")];

  it("creates missing products, re-prices changed ones, activates drafts and leaves correct ones alone", () => {
    const result = planPlaySync(plans, [
      storedProduct("esim_fr_3_30", 509, "ACTIVE", plans[0]),
      storedProduct("esim_us_3_30", 599, "ACTIVE", plans[1]),
      storedProduct("esim_de_1_7", 209, "ACTIVE", plans[3]),
    ]);
    expect(result.upserts.map((u) => [u.productId, u.reason, u.usdCents])).toEqual([
      ["esim_tr_3_30", "missing", 409],
      ["esim_us_3_30", "price", 609],
    ]);
    expect(result.unchanged).toBe(1);
    expect(result.activate).toEqual([]);
    expect(result.deactivate).toEqual([]); // only with deactivateUnlisted

    const drafts = planPlaySync([plans[0]!], [storedProduct("esim_fr_3_30", 509, "DRAFT", plans[0])]);
    expect(drafts.activate).toEqual([{ productId: "esim_fr_3_30", purchaseOptionId: "buy" }]);
  });

  it("applies a markup and can switch off products no longer for sale", () => {
    const result = planPlaySync(plans, [storedProduct("esim_de_1_7", 209, "ACTIVE", plans[3])], { markupPercent: 15, deactivateUnlisted: true });
    expect(result.upserts.find((u) => u.productId === "esim_fr_3_30")!.usdCents).toBe(585);
    expect(result.deactivate).toEqual([{ productId: "esim_de_1_7", purchaseOptionId: "buy" }]);
  });

  it("updates the listing when a plan is renamed", () => {
    const renamed = { ...plans[0]!, name: "France 3 GB · 30 days" };
    expect(planPlaySync([renamed], [storedProduct("esim_fr_3_30", 509, "ACTIVE", plans[0])]).upserts[0]!.reason).toBe("listing");
  });
});

describe("applying the sync", () => {
  it("creates large catalogues in batches of 100, converts each price once and activates everything", async () => {
    const fake = new FakeCatalog();
    const many = Array.from({ length: 250 }, (_, i) => plan(`esim-x${i}-1-7`, 200 + (i % 3)));
    const result = planPlaySync(many, []);
    const report = await applyPlaySync(result, { client: fake, existing: new Map(), sleep: noSleep });
    expect(report).toEqual({ created: 250, updated: 0, activated: 250, deactivated: 0, failed: [] });
    expect(fake.upsertBatches).toEqual([100, 100, 50]);
    expect(fake.conversions.sort()).toEqual([200, 201, 202]);
    expect([...fake.products.values()].every((p) => sellingState(p) === "ACTIVE")).toBe(true);

    // Running again changes nothing.
    const again = planPlaySync(many, await fake.listOneTimeProducts());
    expect(again).toMatchObject({ upserts: [], activate: [], deactivate: [], unchanged: 250 });
  });

  it("retries Google's temporary errors and reports products that still fail", async () => {
    const fake = new FakeCatalog();
    fake.failNextUpserts = 2;
    const report = await applyPlaySync(planPlaySync([plan("esim-fr-3-30", 509)], []), { client: fake, existing: new Map(), sleep: noSleep });
    expect(report.created).toBe(1);
    expect(report.failed).toEqual([]);

    const broken = new FakeCatalog();
    broken.failNextUpserts = 10;
    const failed = await applyPlaySync(planPlaySync([plan("esim-fr-3-30", 509)], []), { client: broken, existing: new Map(), sleep: noSleep });
    expect(failed.created).toBe(0);
    expect(failed.failed.map((f) => f.productId)).toEqual(["esim_fr_3_30"]);
  });

  it("deactivates only what the plan says", async () => {
    const fake = new FakeCatalog();
    const archived = plan("esim-de-1-7", 209, "archived");
    fake.products.set("esim_de_1_7", storedProduct("esim_de_1_7", 209, "ACTIVE", archived));
    const report = await applyPlaySync(planPlaySync([archived], await fake.listOneTimeProducts(), { deactivateUnlisted: true }), {
      client: fake,
      existing: fake.products,
      sleep: noSleep,
    });
    expect(report.deactivated).toBe(1);
    expect(sellingState(fake.products.get("esim_de_1_7")!)).toBe("INACTIVE");
  });
});

describe("Play catalogue API client", () => {
  it("calls Google's one-time product endpoints with the documented shapes", async () => {
    const calls: Array<{ method: string; url: string; body?: unknown }> = [];
    const fakeFetch = async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url, body: typeof init?.body === "string" && init.body.startsWith("{") ? JSON.parse(init.body) : undefined });
      if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "ya29.fake", expires_in: 3600 }));
      if (url.includes("/oneTimeProducts?")) {
        return new Response(
          JSON.stringify(url.includes("pageToken") ? { oneTimeProducts: [{ productId: "b" }] } : { oneTimeProducts: [{ productId: "a" }], nextPageToken: "p2" }),
        );
      }
      if (url.endsWith("pricing:convertRegionPrices")) {
        return new Response(
          JSON.stringify({
            convertedRegionPrices: { MA: { regionCode: "MA", price: { currencyCode: "MAD", units: "21" } } },
            convertedOtherRegionsPrice: { usdPrice: usdMoney(209), eurPrice: { currencyCode: "EUR", units: "1" } },
            regionVersion: { version: "2022/02" },
          }),
        );
      }
      return new Response(JSON.stringify({ oneTimeProducts: [] }));
    };
    const client = createPlayCatalogClient({ env: ENV, fetch: fakeFetch })!;
    expect((await client.listOneTimeProducts()).map((p) => p.productId)).toEqual(["a", "b"]);
    const conversion = await client.convertRegionPrices(usdMoney(209));
    expect(conversion).toMatchObject({ regionsVersion: "2022/02", regionPrices: { MA: { currencyCode: "MAD" } } });
    const product = buildOneTimeProduct(plan("esim-al-0-5-7", 209), "esim_al_0_5_7", conversion, client.packageName);
    await client.upsertOneTimeProducts([product], conversion.regionsVersion);
    await client.setPurchaseOptionStates([{ productId: "esim_al_0_5_7", purchaseOptionId: "buy" }], "active");

    const api = calls.filter((c) => !c.url.includes("oauth2"));
    expect(api.map((c) => `${c.method} ${c.url.replace(BASE, "")}`)).toEqual([
      "GET /oneTimeProducts?pageSize=1000",
      "GET /oneTimeProducts?pageSize=1000&pageToken=p2",
      "POST /pricing:convertRegionPrices",
      "POST /oneTimeProducts:batchUpdate",
      "POST /oneTimeProducts/-/purchaseOptions:batchUpdateStates",
    ]);
    expect(api[2]!.body).toEqual({ price: usdMoney(209) });
    expect(api[3]!.body).toEqual({
      requests: [
        {
          oneTimeProduct: product,
          updateMask: "listings,purchaseOptions",
          regionsVersion: { version: "2022/02" },
          allowMissing: true,
          latencyTolerance: "PRODUCT_UPDATE_LATENCY_TOLERANCE_LATENCY_TOLERANT",
        },
      ],
    });
    expect(api[4]!.body).toEqual({
      requests: [
        {
          activatePurchaseOptionRequest: {
            packageName: "esimprove.app",
            productId: "esim_al_0_5_7",
            purchaseOptionId: "buy",
            latencyTolerance: "PRODUCT_UPDATE_LATENCY_TOLERANCE_LATENCY_TOLERANT",
          },
        },
      ],
    });
  });

  it("needs the key from the environment and refuses oversized batches", async () => {
    expect(createPlayCatalogClient({ env: {} })).toBeNull();
    const client = createPlayCatalogClient({ env: ENV, fetch: async () => new Response("{}") })!;
    const refs = Array.from({ length: PLAY_BATCH_LIMIT + 1 }, (_, i) => ({ productId: `p${i}`, purchaseOptionId: "buy" }));
    await expect(client.setPurchaseOptionStates(refs, "active")).rejects.toThrow(/at most 100/);
  });

  it("the owner script defaults to a dry run and never writes to the database", () => {
    const script = source("scripts/play-billing-products.ts");
    expect(script).toContain('if (args.apply !== true)');
    expect(script).toContain("Dry run: nothing was changed in Google Play");
    expect(script).not.toMatch(/\.(insert|update|delete)\(|runMigrations/);
    expect(JSON.parse(source("package.json")).scripts["play:sync"]).toBe("tsx scripts/play-billing-products.ts sync");
  });
});
