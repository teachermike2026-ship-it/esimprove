import { playProductIdForSlug } from "@/lib/play-billing/products";

/**
 * Site catalogue <-> Google Play products: the bulk-import CSV and the
 * difference report. Pure functions; the scripts in scripts/ feed them the
 * plans from the database and the products from the Play Developer API.
 */

export interface CatalogPlan {
  slug: string;
  name: string;
  priceMinor: number;
  currency: string;
  /** "published" plans are for sale; anything else is not. */
  status: string;
}

export interface PlayCatalogProduct {
  productId: string;
  /** "active" or "inactive". */
  status: string;
  /** Default price (the Play merchant account's currency). */
  priceMicros: number | null;
  currency: string | null;
}

export interface PriceOptions {
  /** Percentage added to the site price for Play (for example 15 to cover Google's fee). Default 0. */
  markupPercent?: number;
  /**
   * Multiplier from the site currency to the Play default currency (1 when
   * the Play merchant account's default currency is the site currency, USD).
   */
  exchangeRate?: number;
}

/** The Play price (in micros of the Play default currency) the site price maps to. */
export function expectedPlayPriceMicros(priceMinor: number, options: PriceOptions = {}): number {
  const factor = (1 + (options.markupPercent ?? 0) / 100) * (options.exchangeRate ?? 1);
  // Round to whole cents first, so Play shows a normal price.
  const cents = Math.round(priceMinor * factor);
  return cents * 10_000;
}

/**
 * Header of Play Console's in-app products import file (Monetize > Products >
 * In-app products > Import). Each row: product ID, published state, purchase
 * type, auto translate, "locale; title; description", auto fill prices
 * (true = Play converts the default price for every country), price in micros
 * of the default currency, pricing template ID.
 */
export const PLAY_CSV_HEADER =
  "Product ID,Published State,Purchase Type,Auto Translate,Locale; Title; Description,Auto Fill Prices,Price,Pricing Template ID";

const TITLE_MAX = 55;
const DESCRIPTION_MAX = 200;

function clean(text: string, max: number): string {
  // ";" separates locale, title and description inside one field.
  const flat = text.replace(/[;\r\n\t]+/g, ", ").replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}

function csvField(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function playTitle(plan: CatalogPlan): string {
  return clean(`${plan.name} eSIM`, TITLE_MAX);
}

export function playDescription(plan: CatalogPlan): string {
  return clean(
    `Data-only eSIM: ${plan.name}. Delivered in the app with a QR code and manual activation code after purchase.`,
    DESCRIPTION_MAX,
  );
}

export interface CsvResult {
  csv: string;
  rows: number;
  /** Published plans left out because their slug cannot form a Play product ID (or they are excluded). */
  skipped: string[];
}

/** Bulk-import CSV with one active product per published plan. */
export function buildPlayProductsCsv(plans: readonly CatalogPlan[], options: PriceOptions = {}): CsvResult {
  const lines = [PLAY_CSV_HEADER];
  const skipped: string[] = [];
  const seen = new Set<string>();
  const sorted = [...plans].filter((plan) => plan.status === "published").sort((a, b) => a.slug.localeCompare(b.slug));
  for (const plan of sorted) {
    const productId = playProductIdForSlug(plan.slug);
    if (!productId || seen.has(productId)) {
      skipped.push(plan.slug);
      continue;
    }
    seen.add(productId);
    lines.push(
      [
        productId,
        "published",
        "managed_by_android",
        "false",
        csvField(`en_US; ${playTitle(plan)}; ${playDescription(plan)}`),
        "true",
        String(expectedPlayPriceMicros(plan.priceMinor, options)),
        "",
      ].join(","),
    );
  }
  return { csv: `${lines.join("\n")}\n`, rows: lines.length - 1, skipped };
}

export type CatalogDifferenceKind =
  | "missing_in_play" // plan for sale on the site, no product in Play
  | "inactive_in_play" // plan for sale on the site, product inactive in Play
  | "active_but_not_for_sale" // product active in Play, plan archived or gone on the site
  | "price_differs" // Play default price differs from the expected price
  | "currency_differs" // Play default currency is not the one prices were computed for
  | "not_mappable"; // published plan whose slug cannot form a Play product ID

export interface CatalogDifference {
  kind: CatalogDifferenceKind;
  productId: string | null;
  planSlug: string | null;
  detail: string;
}

/** Everything that differs between the site catalogue and Play's products. */
export function comparePlayCatalog(
  plans: readonly CatalogPlan[],
  products: readonly PlayCatalogProduct[],
  options: PriceOptions & { playCurrency?: string } = {},
): CatalogDifference[] {
  const out: CatalogDifference[] = [];
  const productById = new Map(products.map((product) => [product.productId, product]));
  const planByProductId = new Map<string, CatalogPlan>();
  const playCurrency = (options.playCurrency ?? "USD").toUpperCase();

  for (const plan of plans) {
    const productId = playProductIdForSlug(plan.slug);
    if (!productId) {
      if (plan.status === "published") {
        out.push({ kind: "not_mappable", productId: null, planSlug: plan.slug, detail: "Slug cannot form a Play product ID (or the plan is excluded)." });
      }
      continue;
    }
    planByProductId.set(productId, plan);
    if (plan.status !== "published") continue;
    const product = productById.get(productId);
    if (!product) {
      out.push({ kind: "missing_in_play", productId, planSlug: plan.slug, detail: "Create this product in Play Console (it is in the CSV)." });
      continue;
    }
    if (product.status !== "active") {
      out.push({ kind: "inactive_in_play", productId, planSlug: plan.slug, detail: "Activate this product in Play Console." });
    }
    if (product.currency && product.currency.toUpperCase() !== playCurrency) {
      out.push({ kind: "currency_differs", productId, planSlug: plan.slug, detail: `Play default currency is ${product.currency}, prices were computed for ${playCurrency}.` });
      continue;
    }
    const expected = expectedPlayPriceMicros(plan.priceMinor, options);
    if (product.priceMicros !== null && product.priceMicros !== expected) {
      out.push({
        kind: "price_differs",
        productId,
        planSlug: plan.slug,
        detail: `Play ${(product.priceMicros / 1_000_000).toFixed(2)} ${playCurrency}, expected ${(expected / 1_000_000).toFixed(2)} ${playCurrency} (site ${(plan.priceMinor / 100).toFixed(2)} ${plan.currency}).`,
      });
    }
  }

  for (const product of products) {
    if (product.status !== "active") continue;
    const plan = planByProductId.get(product.productId);
    if (!plan || plan.status !== "published") {
      out.push({
        kind: "active_but_not_for_sale",
        productId: product.productId,
        planSlug: plan?.slug ?? null,
        detail: plan ? `Plan is ${plan.status} on the site; deactivate the product in Play Console.` : "No plan on the site uses this product ID; deactivate it in Play Console.",
      });
    }
  }
  return out;
}
