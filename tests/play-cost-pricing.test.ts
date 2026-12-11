import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLAY_FEE_RATE,
  DEFAULT_PLAY_MIN_NET_MINOR,
  comparePlayCatalog,
  costBasedPriceCents,
  netAfterPlayFeeCents,
  playPriceMicrosForPlan,
  type CatalogPlan,
} from "@/lib/play-billing/catalog";
import type { PlayOneTimeProduct, PlayPriceConversion } from "@/lib/play-billing/google-api";
import { buildOneTimeProduct, planPlaySync } from "@/lib/play-billing/one-time-products";

function plan(slug: string, priceMinor: number, costMinor?: number): CatalogPlan {
  return { slug, name: `${slug} plan`, priceMinor, currency: "USD", status: "published", costMinor };
}

function conversionFor(cents: number): PlayPriceConversion {
  const money = { currencyCode: "USD", units: String(Math.floor(cents / 100)), nanos: (cents % 100) * 10_000_000 };
  return { regionPrices: { US: money }, usdPrice: money, eurPrice: { ...money, currencyCode: "EUR" }, regionsVersion: "2025/03" };
}

function stored(productId: string, cents: number, forPlan: CatalogPlan): PlayOneTimeProduct {
  const product = buildOneTimeProduct(forPlan, productId, conversionFor(cents), "esimprove.app");
  product.purchaseOptions[0]!.state = "ACTIVE";
  return product;
}

describe("cost-based Play price", () => {
  it("defaults to a 15% fee and US$1.00 minimum net", () => {
    expect(DEFAULT_PLAY_FEE_RATE).toBe(0.15);
    expect(DEFAULT_PLAY_MIN_NET_MINOR).toBe(100);
  });

  it("prices a $10 cost at $12.99 (15% fee) and $15.99 (30% fee)", () => {
    expect(costBasedPriceCents(1000)).toBe(1299);
    expect(costBasedPriceCents(1000, { feeRate: 0.3 })).toBe(1599);
    expect(netAfterPlayFeeCents(1299, 1000, 0.15)).toBe(104);
    expect(netAfterPlayFeeCents(1599, 1000, 0.3)).toBe(119);
  });

  it("matches real plans at 30%", () => {
    // Albania 500 MB / 7 days: cost $0.48 -> (0.48 + 1) / 0.7 = 2.114 -> $2.49
    expect(costBasedPriceCents(48, { feeRate: 0.3 })).toBe(249);
    // cost $26.00 -> 38.57 -> $38.99
    expect(costBasedPriceCents(2600, { feeRate: 0.3 })).toBe(3899);
  });

  it("always ends in .49 or .99, nets at least the minimum, and is the lowest such price", () => {
    for (const feeRate of [0.15, 0.3]) {
      for (let cost = 0; cost <= 30_000; cost += 7) {
        const price = costBasedPriceCents(cost, { feeRate });
        expect([49, 99]).toContain(price % 100);
        expect(price * (1 - feeRate) - cost).toBeGreaterThanOrEqual(100 - 1e-6);
        const previousEnding = price - 50; // the next lower .49/.99 price
        expect(previousEnding * (1 - feeRate) - cost).toBeLessThan(100);
      }
    }
  });

  it("keeps an exact .49/.99 result instead of rounding past it", () => {
    expect(costBasedPriceCents(1049, { feeRate: 0 })).toBe(1149);
    expect(costBasedPriceCents(1099, { feeRate: 0 })).toBe(1199);
    expect(costBasedPriceCents(1100, { feeRate: 0 })).toBe(1249);
  });

  it("honours a different minimum net", () => {
    expect(costBasedPriceCents(1000, { feeRate: 0.3, minNetMinor: 200 })).toBe(1749);
  });

  it("rejects impossible fees and costs", () => {
    expect(() => costBasedPriceCents(100, { feeRate: 1 })).toThrow(/fee/);
    expect(() => costBasedPriceCents(100, { feeRate: -0.1 })).toThrow(/fee/);
    expect(() => costBasedPriceCents(-5)).toThrow(/cost/);
    expect(() => costBasedPriceCents(1.5)).toThrow(/cost/);
  });

  it("uses cost only when cost pricing is on; the site rule is unchanged", () => {
    const p = plan("esim-fr-3-30", 509, 160);
    expect(playPriceMicrosForPlan(p)).toBe(5_090_000);
    expect(playPriceMicrosForPlan(p, { markupPercent: 10 })).toBe(5_600_000);
    expect(playPriceMicrosForPlan(p, { costPricing: { feeRate: 0.3 } })).toBe(3_990_000);
    expect(playPriceMicrosForPlan(plan("esim-fr-3-30", 509), { costPricing: {} })).toBeNull();
  });
});

describe("sync planning with cost pricing", () => {
  it("prices new products from cost and lists plans without a cost", () => {
    const result = planPlaySync([plan("esim-fr-3-30", 509, 160), plan("esim-de-1-7", 209)], [], { costPricing: { feeRate: 0.3 } });
    expect(result.upserts.map((u) => [u.productId, u.usdCents])).toEqual([["esim_fr_3_30", 399]]);
    expect(result.missingCost).toEqual(["esim-de-1-7"]);
  });

  it("re-prices products that still carry the website price", () => {
    const p = plan("esim-fr-3-30", 509, 160);
    const result = planPlaySync([p], [stored("esim_fr_3_30", 509, p)], { costPricing: { feeRate: 0.3 } });
    expect(result.upserts).toHaveLength(1);
    expect(result.upserts[0]).toMatchObject({ productId: "esim_fr_3_30", usdCents: 399, reason: "price" });
  });

  it("leaves products alone once they have the cost-based price", () => {
    const p = plan("esim-fr-3-30", 509, 160);
    const result = planPlaySync([p], [stored("esim_fr_3_30", 399, p)], { costPricing: { feeRate: 0.3 } });
    expect(result.upserts).toHaveLength(0);
    expect(result.unchanged).toBe(1);
  });

  it("without cost pricing behaves as before (website price, no missingCost)", () => {
    const result = planPlaySync([plan("esim-fr-3-30", 509)], []);
    expect(result.upserts[0]!.usdCents).toBe(509);
    expect(result.missingCost).toBeUndefined();
  });
});

describe("difference check with cost pricing", () => {
  const products = [{ productId: "esim_fr_3_30", status: "active", priceMicros: 5_090_000, currency: "USD" }];

  it("expects the cost-based price", () => {
    const diffs = comparePlayCatalog([plan("esim-fr-3-30", 509, 160)], products, { costPricing: { feeRate: 0.3 } });
    expect(diffs.map((d) => d.kind)).toEqual(["price_differs"]);
    expect(diffs[0]!.detail).toContain("expected 3.99");
  });

  it("reports plans without a cost", () => {
    const diffs = comparePlayCatalog([plan("esim-fr-3-30", 509)], products, { costPricing: {} });
    expect(diffs.map((d) => d.kind)).toEqual(["missing_cost"]);
  });
});

describe("play:sync script options", () => {
  const script = readFileSync(path.join(process.cwd(), "scripts", "play-billing-products.ts"), "utf8");

  it("offers --pricing cost with --fee and --min-net, and stays a dry run without --apply", () => {
    expect(script).toContain('args.pricing');
    expect(script).toContain('"fee"');
    expect(script).toContain('"min-net"');
    expect(script).toContain("costMinor: plans.costMinor");
    expect(script).toContain("Dry run: nothing was changed in Google Play.");
  });
});
