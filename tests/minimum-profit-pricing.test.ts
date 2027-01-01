/**
 * Owner's rule of 1 January 2027: at least $1.50 profit on plans with a base
 * price under $5 and $3.00 from $5 up, on the website and in the Android app.
 * Pure calculation tests: no database, no provider, no network.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  WEBSITE_PROFIT_FLOOR,
  pricingAssumptions,
  pricingPolicy,
  sellingPriceFromCost,
  websitePricingPolicy,
} from "@/lib/pricing-config";
import { costBasedPriceCents, playPriceMicrosForPlan } from "@/lib/play-billing/catalog";
import { isInPlayCatalogue } from "@/lib/play-billing/play-catalogue";
import { playUsdCents } from "@/lib/play-billing/usd-prices";

const noEnv = {} as NodeJS.ProcessEnv;
const BASE = pricingPolicy(noEnv);
const WEBSITE = websitePricingPolicy(noEnv);
const cardFee = (price: number) => price * 0.057 + 35;
const wanted = (cost: number) => (sellingPriceFromCost(cost, BASE) < 500 ? 150 : 300);

describe("website price", () => {
  it.each([
    [30, 228],
    [70, 271],
    [218, 428],
    [604, 996],
    [1090, 1645],
  ])("cost %i cents sells for %i cents", (cost, price) => {
    expect(sellingPriceFromCost(cost, WEBSITE)).toBe(price);
  });

  it("leaves the wanted profit after the card fee, is never below the base price, and is not raised more than needed", () => {
    for (let cost = 1; cost <= 30_000; cost += 1) {
      const price = sellingPriceFromCost(cost, WEBSITE);
      const base = sellingPriceFromCost(cost, BASE);
      expect(price - cost - cardFee(price)).toBeGreaterThanOrEqual(wanted(cost) - 1e-6);
      expect(price).toBeGreaterThanOrEqual(base);
      if (price > base) expect(price - 1 - cost - cardFee(price - 1)).toBeLessThan(wanted(cost));
    }
  });

  it("a plan that costs more never sells for less", () => {
    for (let cost = 2; cost <= 30_000; cost += 1) {
      expect(sellingPriceFromCost(cost, WEBSITE)).toBeGreaterThanOrEqual(sellingPriceFromCost(cost - 1, WEBSITE));
    }
  });

  it("uses the $3 profit from a base price of exactly $5.00", () => {
    expect(sellingPriceFromCost(326, BASE)).toBe(499);
    expect(sellingPriceFromCost(327, BASE)).toBe(501);
    expect(sellingPriceFromCost(326, WEBSITE)).toBe(542);
    expect(sellingPriceFromCost(327, WEBSITE)).toBe(703);
  });

  it("matches the two real card fees it is based on", () => {
    const fee = (price: number) => Math.round((price * WEBSITE_PROFIT_FLOOR.feeBps) / 10_000 + WEBSITE_PROFIT_FLOOR.feeFixedMinor);
    expect(Math.abs(fee(115) - 41)).toBeLessThanOrEqual(1);
    expect(Math.abs(fee(376) - 56)).toBeLessThanOrEqual(1);
  });

  it("describes the rule", () => {
    expect(pricingAssumptions(WEBSITE).pricingRule).toContain("at least $1.50 profit after the card fee ($3.00 from $5.00)");
  });

  it("is the rule the supplier sync uses when no other is given", () => {
    const sync = readFileSync("lib/supplier-catalog/esimaccess-sync.ts", "utf8");
    expect(sync).toContain("options.pricing ?? websitePricingPolicy()");
  });
});

describe("Android app price", () => {
  const pricing = { feeRate: 0.3, tieredNet: true };

  it("leaves the wanted profit after Google's 30% fee and ends in .49 or .99", () => {
    for (let cost = 1; cost <= 30_000; cost += 1) {
      const price = costBasedPriceCents(cost, pricing);
      expect([49, 99]).toContain(price % 100);
      expect(price * 0.7 - cost).toBeGreaterThanOrEqual(wanted(cost) - 1e-6);
      expect((price - 50) * 0.7 - cost).toBeLessThan(wanted(cost));
    }
  });

  it("prices a plan for Google Play with the same rule", () => {
    const plan = { slug: "esim-us-10-30", name: "United States 10GB 30Days", priceMinor: 996, currency: "USD", status: "published", costMinor: 604 };
    expect(playPriceMicrosForPlan(plan, { costPricing: pricing })).toBe(12_990_000);
  });

  it("the prices shown in the app follow the rule", () => {
    // esim_us_10_30 costs $6.04 at the supplier.
    expect(isInPlayCatalogue("esim_us_10_30")).toBe(true);
    expect(playUsdCents("esim_us_10_30")).toBe(1299);
  });
});
