/**
 * Pricing rule: supplier cost + 50% + $0.10, one price for every payment method.
 * Pure calculation tests: no database, no provider, no network.
 */
import { describe, expect, it } from "vitest";
import {
  effectiveMarkupBps,
  netProfitMargin,
  netProfitMinor,
  pricingAssumptions,
  pricingConfigurationProblems,
  pricingPolicy,
  sellingPriceFromCost,
} from "@/lib/pricing-config";

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;
const POLICY = pricingPolicy(env({}));

describe("selling price", () => {
  it("uses 50% markup, $0.10 add-on and the documented card fee by default", () => {
    expect(POLICY).toEqual({ markupBps: 5000, addOnMinor: 10, feeBps: 420, feeFixedMinor: 30 });
  });

  it.each([
    [30, 55],
    [168, 262],
    [292, 448],
    [520, 790],
    [1280, 1930],
    [604, 916],
  ])("cost %i cents sells for %i cents", (cost, price) => {
    expect(sellingPriceFromCost(cost, POLICY)).toBe(price);
  });

  it("rounds half a cent up", () => {
    expect(sellingPriceFromCost(35, POLICY)).toBe(63);
  });

  it("rejects non-positive or unsafe costs", () => {
    expect(() => sellingPriceFromCost(0, POLICY)).toThrow();
    expect(() => sellingPriceFromCost(-1, POLICY)).toThrow();
    expect(() => sellingPriceFromCost(1.5, POLICY)).toThrow();
  });

  it("a lower markup gives a lower price", () => {
    expect(sellingPriceFromCost(292, { ...POLICY, markupBps: 3500 })).toBe(404);
  });
});

describe("profit reporting", () => {
  it("deducts the card fee, which makes the cheapest plans lose money by card", () => {
    expect(netProfitMinor(448, 292, POLICY)).toBeCloseTo(107.18, 2);
    expect(netProfitMinor(55, 30, POLICY)).toBeLessThan(0);
    expect(netProfitMargin(448, 292, POLICY)).toBeCloseTo(0.239, 3);
  });

  it("reports the markup over cost and describes the rule", () => {
    expect(effectiveMarkupBps(448, 292)).toBe(5342);
    expect(pricingAssumptions(POLICY).pricingRule).toBe("supplier cost + 50% + $0.10");
  });
});

describe("environment configuration", () => {
  it("supports overrides and ignores the retired margin variables", () => {
    expect(
      pricingPolicy(env({ ESIMPROVE_MARKUP_PCT: "60", ESIMPROVE_PRICE_ADDON_USD: "0.60", ESIMPROVE_CARD_FEE_PERCENT: "2.7" })),
    ).toEqual({ markupBps: 6000, addOnMinor: 60, feeBps: 270, feeFixedMinor: 30 });
    expect(pricingPolicy(env({ ESIMPROVE_MARGIN_TARGET_PCT: "60", ESIMPROVE_MIN_NET_PROFIT_USD: "2.00" }))).toEqual(POLICY);
  });

  it.each(["ESIMPROVE_MARKUP_PCT", "ESIMPROVE_PRICE_ADDON_USD", "ESIMPROVE_CARD_FEE_PERCENT", "ESIMPROVE_CARD_FEE_FIXED_USD"])(
    "rejects a malformed %s",
    (name) => {
      expect(() => pricingPolicy(env({ [name]: "abc" }))).toThrow();
      expect(pricingConfigurationProblems(env({ [name]: "abc" }))).toHaveLength(1);
    },
  );
});
