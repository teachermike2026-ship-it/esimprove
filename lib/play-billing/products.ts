/**
 * Google Play products sold inside the Android app (ANDROID_APP_PURCHASE_MODE
 * = play_billing). This is the ONE place that maps an ESIMPROVE plan to a Play
 * product.
 *
 * Every plan in the catalogue maps to a Play product ID by one fixed rule: the
 * plan slug with "-" replaced by "_" (for example plan `esim-fr-3-30` <->
 * product `esim_fr_3_30`). So plans that the daily catalogue sync adds are
 * mapped automatically; they become buyable in the app once the product with
 * that ID exists and is active in Play Console
 * (`npm run play:csv` writes the bulk-import file, `npm run play:check` lists
 * what differs between the site and Play).
 *
 * Play product IDs are permanent: never change this rule once products exist.
 * Use the lists below for exceptions only.
 */
import retired from "@/lib/play-billing/retired-product-ids.json";

/** Suffix added to a retired product ID to sell its plan under a new ID. */
export const PLAY_PRODUCT_ID_V2_SUFFIX = "_v2";

/**
 * Product IDs Google Play will never accept again: they were deleted, and Play
 * refuses a deleted ID for ever ("Product ID already in use"). Their plans are
 * sold as `<old ID>_v2`. The old ID still maps to its plan, so a purchase made
 * under it is still checked and delivered.
 */
export const PLAY_RETIRED_PRODUCT_IDS: ReadonlySet<string> = new Set((retired as { productIds: string[] }).productIds);

/** Plan slug -> Play product ID, for a plan whose ID must differ from the rule. */
export const PLAY_PRODUCT_ID_OVERRIDES: Readonly<Record<string, string>> = Object.fromEntries(
  [...PLAY_RETIRED_PRODUCT_IDS].map((id) => [id.replace(/_/g, "-"), `${id}${PLAY_PRODUCT_ID_V2_SUFFIX}`]),
);

/**
 * Plans that are never sold through Google Play in the app.
 * esim-nc-20-30 (New Caledonia 20 GB): its price is above Play's highest allowed
 * price in South Korea (₩600,000), so Play refuses the product.
 */
export const PLAY_EXCLUDED_PLAN_SLUGS: readonly string[] = ["esim-nc-20-30"];

/** Play's product ID rules: starts with a lowercase letter or digit; lowercase letters, digits, "_" and "." only. */
export const PLAY_PRODUCT_ID_PATTERN = /^[a-z0-9][a-z0-9_.]{0,138}$/;

/** Play product ID for a plan, or null when the plan is excluded or its slug cannot form a valid ID. */
export function playProductIdForSlug(planSlug: string): string | null {
  if (PLAY_EXCLUDED_PLAN_SLUGS.includes(planSlug)) return null;
  const id = PLAY_PRODUCT_ID_OVERRIDES[planSlug] ?? planSlug.replace(/-/g, "_");
  return PLAY_PRODUCT_ID_PATTERN.test(id) ? id : null;
}

/** The plan slug a Play product ID belongs to, or null when the ID is not one of ours. */
export function planSlugForProductId(productId: string): string | null {
  if (!PLAY_PRODUCT_ID_PATTERN.test(productId)) return null;
  if (PLAY_RETIRED_PRODUCT_IDS.has(productId)) {
    const slug = productId.replace(/_/g, "-");
    return PLAY_EXCLUDED_PLAN_SLUGS.includes(slug) ? null : slug;
  }
  for (const [slug, id] of Object.entries(PLAY_PRODUCT_ID_OVERRIDES)) {
    if (id === productId) return PLAY_EXCLUDED_PLAN_SLUGS.includes(slug) ? null : slug;
  }
  const slug = productId.replace(/_/g, "-");
  return playProductIdForSlug(slug) === productId ? slug : null;
}
