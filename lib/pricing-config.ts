/**
 * Central pricing for supplier-backed eSIM packages.
 *
 *   base price = supplier cost + 50 % (half a cent rounds up) + $0.10
 *
 * Website price (websitePricingPolicy) = the base price, raised when needed so
 * a card sale leaves a minimum profit after the card fee (owner's decision of
 * 1 January 2027): $1.50 when the base price is under $5, $3.00 from $5 up.
 *
 * One stored price for every payment method.
 *
 * Supplier retailPrice is stored as a reference in supplierMetadata and is never
 * used as the selling price.
 *
 * Payment fee schedule (Whop, verified 2026-11-25; see docs/ESIM-ACCESS-CATALOG.md):
 *   card   = 2.7 % + $0.30 domestic; + 1.5 % international = 4.2 % + $0.30
 *   crypto = no processor fee for ESIMPROVE
 */

export const DEFAULT_MARKUP_BPS = 5000; // 50 % on top of supplier cost
export const DEFAULT_ADD_ON_MINOR = 10; // $0.10
export const DEFAULT_CARD_FEE_PERCENT = 4.2;
export const DEFAULT_CARD_FEE_FIXED_MINOR = 30;

/** Minimum profit per sale, and the card fee it is calculated with. */
export interface ProfitFloor {
  /** Base prices from this amount up use `largeNetMinor`. */
  largeFromMinor: number;
  smallNetMinor: number;
  largeNetMinor: number;
  /** Real card fee, in basis points and minor units. */
  feeBps: number;
  feeFixedMinor: number;
}

/**
 * The fee is measured on the first two real card sales in Whop, both paid in a
 * foreign currency: $0.41 on $1.15 and $0.56 on $3.76, so about 5.7 % + $0.35.
 */
export const WEBSITE_PROFIT_FLOOR: ProfitFloor = {
  largeFromMinor: 500,
  smallNetMinor: 150,
  largeNetMinor: 300,
  feeBps: 570,
  feeFixedMinor: 35,
};

export interface PricingPolicy {
  /** Markup over supplier cost, in basis points (50 % → 5000). */
  markupBps: number;
  /** Flat amount added after the markup, in minor units. */
  addOnMinor: number;
  /** Card fee percentage in basis points, for profit reporting. */
  feeBps: number;
  /** Card fee fixed part in minor units, for profit reporting. */
  feeFixedMinor: number;
  /** Minimum profit per sale; without it the price is the base price. */
  profitFloor?: ProfitFloor;
}

function parseUsdMinor(raw: string, name: string): number {
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(raw)) throw new Error(`${name} must be a USD amount such as 1.00`);
  const [whole, fraction = ""] = raw.split(".");
  return Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
}

function parsePercentBps(raw: string, name: string, maxBps: number): number {
  const bps = /^\d{1,3}(\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : NaN;
  if (!(bps >= 0 && bps <= maxBps)) throw new Error(`${name} must be a percentage from 0 to ${maxBps / 100}`);
  return bps;
}

/**
 * Pricing policy from the environment:
 *   ESIMPROVE_MARKUP_PCT          — markup over supplier cost (default 50)
 *   ESIMPROVE_PRICE_ADDON_USD     — flat add-on (default 0.10)
 *   ESIMPROVE_CARD_FEE_PERCENT    — card fee percentage (default 4.2)
 *   ESIMPROVE_CARD_FEE_FIXED_USD  — card fee fixed part (default 0.30)
 */
export function pricingPolicy(env: NodeJS.ProcessEnv = process.env): PricingPolicy {
  const read = (name: string) => (env[name] ?? "").trim();
  const markup = read("ESIMPROVE_MARKUP_PCT");
  const addOn = read("ESIMPROVE_PRICE_ADDON_USD");
  const feePct = read("ESIMPROVE_CARD_FEE_PERCENT");
  const feeFixed = read("ESIMPROVE_CARD_FEE_FIXED_USD");
  return {
    markupBps: markup ? parsePercentBps(markup, "ESIMPROVE_MARKUP_PCT", 50_000) : DEFAULT_MARKUP_BPS,
    addOnMinor: addOn ? parseUsdMinor(addOn, "ESIMPROVE_PRICE_ADDON_USD") : DEFAULT_ADD_ON_MINOR,
    feeBps: feePct
      ? parsePercentBps(feePct, "ESIMPROVE_CARD_FEE_PERCENT", 4999)
      : Math.round(DEFAULT_CARD_FEE_PERCENT * 100),
    feeFixedMinor: feeFixed
      ? parseUsdMinor(feeFixed, "ESIMPROVE_CARD_FEE_FIXED_USD")
      : DEFAULT_CARD_FEE_FIXED_MINOR,
  };
}

/** The policy the website's prices are stored with: the base rule plus the minimum profit. */
export function websitePricingPolicy(env: NodeJS.ProcessEnv = process.env): PricingPolicy {
  return { ...pricingPolicy(env), profitFloor: WEBSITE_PROFIT_FLOOR };
}

/** Problems with the pricing environment, for production configuration checks. */
export function pricingConfigurationProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  try {
    pricingPolicy(env);
    return [];
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

/** Minimum profit wanted on a plan, chosen by its base price. */
export function minimumProfitMinor(basePriceMinor: number, floor: ProfitFloor = WEBSITE_PROFIT_FLOOR): number {
  return basePriceMinor < floor.largeFromMinor ? floor.smallNetMinor : floor.largeNetMinor;
}

/** Selling price in minor units. */
export function sellingPriceFromCost(costMinor: number, policy: PricingPolicy = pricingPolicy()): number {
  if (!Number.isSafeInteger(costMinor) || costMinor <= 0) {
    throw new Error("costMinor must be a positive integer in minor units");
  }
  const base = costMinor + Math.floor((costMinor * policy.markupBps + 5000) / 10_000) + policy.addOnMinor;
  const floor = policy.profitFloor;
  if (!floor) return base;
  const needed = costMinor + minimumProfitMinor(base, floor) + floor.feeFixedMinor;
  return Math.max(base, Math.ceil((needed * 10_000) / (10_000 - floor.feeBps)));
}

/** Net profit (minor units) for a card sale at `priceMinor`. May include fractional cents. */
export function netProfitMinor(priceMinor: number, costMinor: number, policy: PricingPolicy = pricingPolicy()): number {
  const fee = (priceMinor * policy.feeBps) / 10_000 + policy.feeFixedMinor;
  return priceMinor - costMinor - fee;
}

/** Net profit margin (0–1) for a sale at `priceMinor`. */
export function netProfitMargin(priceMinor: number, costMinor: number, policy: PricingPolicy = pricingPolicy()): number {
  if (priceMinor <= 0) return 0;
  return netProfitMinor(priceMinor, costMinor, policy) / priceMinor;
}

/** Effective markup over cost in basis points (informational; stored on plans). */
export function effectiveMarkupBps(priceMinor: number, costMinor: number): number {
  return Math.round(((priceMinor - costMinor) / costMinor) * 10_000);
}

/** The rule and the fees not built into prices; shown in reports and docs. */
export function pricingAssumptions(policy: PricingPolicy = pricingPolicy()) {
  const floor = policy.profitFloor;
  return {
    pricingRule:
      `supplier cost + ${policy.markupBps / 100}% + $${(policy.addOnMinor / 100).toFixed(2)}` +
      (floor
        ? `, and at least $${(floor.smallNetMinor / 100).toFixed(2)} profit after the card fee ($${(floor.largeNetMinor / 100).toFixed(2)} from $${(floor.largeFromMinor / 100).toFixed(2)})`
        : ""),
    unifiedPriceBasis: "the same stored price for card and crypto",
    cardFeeNotIncluded: `${policy.feeBps / 100}% + $${(policy.feeFixedMinor / 100).toFixed(2)} per card payment`,
    retailPriceRole: "stored as a reference in supplierMetadata; never used as the selling price",
  };
}
