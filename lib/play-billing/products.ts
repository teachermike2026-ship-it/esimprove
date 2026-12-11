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
 * Use the two lists below for exceptions only.
 */

/** Plan slug -> Play product ID, for a plan whose ID must differ from the rule. */
export const PLAY_PRODUCT_ID_OVERRIDES: Readonly<Record<string, string>> = {};

/** Plans that are never sold through Google Play in the app. */
export const PLAY_EXCLUDED_PLAN_SLUGS: readonly string[] = [];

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
  for (const [slug, id] of Object.entries(PLAY_PRODUCT_ID_OVERRIDES)) {
    if (id === productId) return PLAY_EXCLUDED_PLAN_SLUGS.includes(slug) ? null : slug;
  }
  const slug = productId.replace(/_/g, "-");
  return playProductIdForSlug(slug) === productId ? slug : null;
}
