/**
 * Play product IDs that Google Play refuses for ever (deleted earlier) are sold
 * as "<old ID>_v2". Both the old and the new ID must map to the same plan, so a
 * purchase made under either is checked and delivered. New Caledonia 20 GB is
 * left out of Play (its price is above Play's maximum in South Korea).
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

import catalogue from "@/lib/play-billing/play-catalogue.json";
import retired from "@/lib/play-billing/retired-product-ids.json";
import type { DatabaseHandle } from "@/lib/db/client";
import { esims, orderItems, orders, plans } from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import { setSupplierAdapterOverride } from "@/lib/integrations/supplier";
import { setSupplierBalanceFetcherOverride } from "@/lib/fulfillment-readiness";
import { setFulfillmentSleepForTests } from "@/lib/fulfillment";
import type { CreateSupplierOrderInput, SupplierAdapter, SupplierEsim } from "@/lib/integrations/supplier/types";
import { PlayApiError, type PlayBillingClient, type PlayProductPurchase } from "@/lib/play-billing/google-api";
import { PlayPurchaseError, verifyPlayPurchase } from "@/lib/play-billing/purchases";
import { isInPlayCatalogue } from "@/lib/play-billing/play-catalogue";
import { isCountryPlanId } from "@/lib/play-billing/selection";
import { productAreaCode, playCountries } from "@/lib/play-billing/app-destinations";
import { isPlanSoldInApp } from "@/components/plan-buy-label";
import {
  PLAY_EXCLUDED_PLAN_SLUGS,
  PLAY_PRODUCT_ID_PATTERN,
  PLAY_PRODUCT_ID_V2_SUFFIX,
  PLAY_RETIRED_PRODUCT_IDS,
  planSlugForProductId,
  playProductIdForSlug,
} from "@/lib/play-billing/products";

const ids = (catalogue as { productIds: string[] }).productIds;
const retiredIds = (retired as { productIds: string[] }).productIds;

describe("retired Play product IDs and their _v2 replacements", () => {
  it("lists 236 retired IDs, valid and unique, none of them in the shipped list", () => {
    expect(retiredIds).toHaveLength(236);
    expect((retired as { count: number }).count).toBe(236);
    expect(new Set(retiredIds).size).toBe(236);
    expect(PLAY_RETIRED_PRODUCT_IDS.size).toBe(236);
    for (const id of retiredIds) {
      expect(id).toMatch(PLAY_PRODUCT_ID_PATTERN);
      expect(id.endsWith(PLAY_PRODUCT_ID_V2_SUFFIX)).toBe(false);
      expect(isInPlayCatalogue(id)).toBe(false);
    }
  });

  it("sells each retired plan as <old ID>_v2, and the shipped list has all 236 of them", () => {
    expect(PLAY_PRODUCT_ID_V2_SUFFIX).toBe("_v2");
    for (const id of retiredIds) {
      const slug = id.replace(/_/g, "-");
      const v2 = `${id}_v2`;
      expect(playProductIdForSlug(slug)).toBe(v2);
      expect(v2).toMatch(PLAY_PRODUCT_ID_PATTERN);
      expect(isInPlayCatalogue(v2)).toBe(true);
      expect(isPlanSoldInApp(slug)).toBe(true);
    }
    expect(ids.filter((id) => id.endsWith("_v2"))).toHaveLength(236);
  });

  it("maps both the old ID and the _v2 ID back to the same plan", () => {
    for (const id of retiredIds) {
      const slug = id.replace(/_/g, "-");
      expect(planSlugForProductId(id)).toBe(slug);
      expect(planSlugForProductId(`${id}_v2`)).toBe(slug);
    }
    expect(planSlugForProductId("esim_ad_10_30")).toBe("esim-ad-10-30");
    expect(planSlugForProductId("esim_ad_10_30_v2")).toBe("esim-ad-10-30");
    expect(playProductIdForSlug("esim-ad-10-30")).toBe("esim_ad_10_30_v2");
  });

  it("leaves every other plan on the usual rule, and refuses a _v2 ID that was never issued", () => {
    expect(playProductIdForSlug("esim-fr-5-30")).toBe("esim_fr_5_30");
    expect(planSlugForProductId("esim_fr_5_30")).toBe("esim-fr-5-30");
    // Never issued: not read as the real plan (the purchase is then refused, see below).
    expect(planSlugForProductId("esim_fr_5_30_v2")).not.toBe("esim-fr-5-30");
    expect(planSlugForProductId("esim_ad_10_30_v3")).not.toBe("esim-ad-10-30");
    for (const id of ids) {
      const slug = planSlugForProductId(id);
      expect(slug).not.toBeNull();
      expect(playProductIdForSlug(slug!)).toBe(id);
    }
  });

  it("reads a _v2 ID like the old one: same area, same country or region", () => {
    expect(productAreaCode("esim_ad_10_30_v2")).toBe("ad");
    expect(isCountryPlanId("esim_ad_10_30_v2")).toBe(true);
    expect(isCountryPlanId("esim_af_21_10_30_v2")).toBe(false);
    const andorra = playCountries().find((country) => country.code === "AD");
    expect(andorra?.productIds).toEqual(["esim_ad_10_30_v2", "esim_ad_20_30_v2", "esim_ad_3_15_v2", "esim_ad_5_30_v2"]);
  });
});

describe("New Caledonia 20 GB is not sold through Play", () => {
  it("is excluded: no product ID, not in the list, and its old ID maps to nothing", () => {
    expect(PLAY_EXCLUDED_PLAN_SLUGS).toContain("esim-nc-20-30");
    expect(playProductIdForSlug("esim-nc-20-30")).toBeNull();
    expect(planSlugForProductId("esim_nc_20_30")).toBeNull();
    expect(isInPlayCatalogue("esim_nc_20_30")).toBe(false);
    expect(isPlanSoldInApp("esim-nc-20-30")).toBe(false);
  });

  it("keeps New Caledonia's other plans in the list", () => {
    expect(ids.filter((id) => id.startsWith("esim_nc_")).length).toBeGreaterThanOrEqual(1);
  });

  it("ships 953 product IDs", () => {
    expect(ids).toHaveLength(953);
    expect((catalogue as { count: number }).count).toBe(953);
  });
});

// ---------------------------------------------------------------- purchase checking and delivery

class FakePlay implements PlayBillingClient {
  purchases = new Map<string, PlayProductPurchase>();
  acknowledged: string[] = [];
  consumed: string[] = [];
  set(token: string, purchase: PlayProductPurchase) {
    this.purchases.set(token, { acknowledgementState: 0, consumptionState: 0, quantity: 1, ...purchase });
  }
  async getProductPurchase(_productId: string, token: string) {
    const purchase = this.purchases.get(token);
    if (!purchase) throw new PlayApiError(404, "not found");
    return { ...purchase };
  }
  async acknowledge(_productId: string, token: string) {
    this.acknowledged.push(token);
    this.purchases.get(token)!.acknowledgementState = 1;
  }
  async consume(_productId: string, token: string) {
    this.consumed.push(token);
    this.purchases.get(token)!.consumptionState = 1;
  }
  async listVoidedPurchases() {
    return [];
  }
  async listInAppProducts() {
    return [];
  }
}

let profileNo = 1;
function profile(): SupplierEsim {
  const tail = String(profileNo++).padStart(4, "0");
  return { supplierEsimId: `3622300000${tail}`, iccid: `894310817000088${tail}`, lpa: `LPA:1$rsp.example.test$V${tail}`, smdpAddress: "rsp.example.test", matchingId: `V${tail}`, status: "GOT_RESOURCE" };
}

class FakeSupplier implements SupplierAdapter {
  readonly key = "esimaccess";
  readonly mode = "live" as const;
  readonly isMock = false;
  readonly capabilities = { createOrder: true };
  readonly retry = { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, backoffMultiplier: 1 };
  readonly timeoutMs = 1000;
  readonly apiVersion = "fake";
  createCalls: CreateSupplierOrderInput[] = [];
  private orders = new Map<string, string>();
  async createOrder(input: CreateSupplierOrderInput) {
    this.createCalls.push(input);
    const orderNo = this.orders.get(input.transactionId) ?? `V${this.orders.size + 1}`;
    this.orders.set(input.transactionId, orderNo);
    return { supplierOrderId: orderNo, status: "ordered", esims: [] };
  }
  async getEsims() {
    return [profile()];
  }
  async getOrder(orderNo: string) {
    return { supplierOrderId: orderNo, status: "allocated", esims: [profile()] };
  }
  async healthCheck() {
    return { ok: true, message: "fake", checkedAt: new Date() };
  }
}

describe("a purchase under the old ID or the _v2 ID is checked and delivered", () => {
  let handle: DatabaseHandle;
  const SLUG = "esim-ad-10-30";
  let seq = 0;
  const token = () => `play.v2.token.${Date.now()}.${++seq}`;

  beforeAll(async () => {
    setSupplierBalanceFetcherOverride(async () => 1_000_000);
    setFulfillmentSleepForTests(async () => undefined);
    const { makeTestDb } = await import("./helpers/db");
    handle = await makeTestDb();
    const existing = (await handle.db.select().from(plans).where(eq(plans.slug, SLUG)))[0];
    if (existing) {
      await handle.db.update(plans).set({ status: "published", isDemo: false, supplierKey: "esimaccess" }).where(eq(plans.id, existing.id));
    } else {
      const base = (await handle.db.select().from(plans).limit(1))[0]!;
      await handle.db.insert(plans).values({
        ...base,
        id: newId("plan"),
        slug: SLUG,
        name: "Andorra 10GB 30Days",
        supplierKey: "esimaccess",
        supplierProductId: "PAD10G30D",
        costMinor: 1400,
        priceMinor: 2149,
        status: "published",
        isDemo: false,
        supplierMetadata: { dataType: 1 },
      });
    }
  }, 180_000);
  afterEach(() => setSupplierAdapterOverride(null));
  afterAll(async () => {
    setSupplierBalanceFetcherOverride(null);
    setFulfillmentSleepForTests(null);
    await handle.close();
  });

  for (const productId of ["esim_ad_10_30_v2", "esim_ad_10_30"]) {
    it(`${productId}: uses the default ID mapping, delivers the Andorra plan once, then acknowledges`, async () => {
      const supplier = new FakeSupplier();
      setSupplierAdapterOverride(() => supplier);
      const play = new FakePlay();
      const t = token();
      play.set(t, { purchaseState: 0, orderId: `GPA.V2.${seq}`, regionCode: "AD", productId });
      // No resolvePlanSlug: the real planSlugForProductId is used.
      const result = await verifyPlayPurchase(handle.db, { productId, purchaseToken: t }, { client: play });
      expect(result).toMatchObject({ status: "delivered", acknowledged: true, duplicate: false });
      const order = (await handle.db.select().from(orders).where(eq(orders.orderNumber, result.orderNumber!)))[0]!;
      expect(order).toMatchObject({ paymentStatus: "paid", fulfillmentStatus: "delivered" });
      const items = await handle.db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      expect(items).toHaveLength(1);
      const plan = (await handle.db.select().from(plans).where(eq(plans.id, items[0]!.planId)))[0]!;
      expect(plan.slug).toBe(SLUG);
      expect(await handle.db.select().from(esims).where(eq(esims.orderItemId, items[0]!.id))).toHaveLength(1);
      expect(supplier.createCalls).toHaveLength(1);
      expect(play.acknowledged).toEqual([t]);
      expect(play.consumed).toEqual([t]);
    }, 60_000);
  }

  it("refuses a _v2 ID that was never issued", async () => {
    const play = new FakePlay();
    const t = token();
    play.set(t, { purchaseState: 0, orderId: "GPA.V2.X", productId: "esim_fr_5_30_v2" });
    const supplier = new FakeSupplier();
    setSupplierAdapterOverride(() => supplier);
    await expect(verifyPlayPurchase(handle.db, { productId: "esim_fr_5_30_v2", purchaseToken: t }, { client: play })).rejects.toBeInstanceOf(PlayPurchaseError);
    expect(supplier.createCalls).toHaveLength(0);
    expect(play.acknowledged).toEqual([]);
  });
});
