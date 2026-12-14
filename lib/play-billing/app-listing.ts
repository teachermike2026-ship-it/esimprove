/**
 * Which plans the Android app shows: only plans whose Google Play product is
 * in the Play list (play-catalogue.json, 953 products). The website shows
 * every plan; this list only drives app-only markup (see
 * app/android-app-play-list.css and components/app-play-list.tsx).
 */
import { isInPlayCatalogue, playCatalogueProductIds } from "@/lib/play-billing/play-catalogue";
import { planSlugForProductId, playProductIdForSlug } from "@/lib/play-billing/products";

/** True when the plan is sold in the Android app (its Play product is in the Play list). */
export function isPlanSoldInApp(slug: string): boolean {
  const productId = playProductIdForSlug(slug);
  return productId !== null && isInPlayCatalogue(productId);
}

let cachedSlugs: string[] | null = null;

/** Slugs of every plan in the Play list, sorted. */
export function appPlanSlugs(): readonly string[] {
  if (cachedSlugs) return cachedSlugs;
  const slugs = new Set<string>();
  for (const productId of playCatalogueProductIds()) {
    const slug = planSlugForProductId(productId);
    if (slug && isPlanSoldInApp(slug)) slugs.add(slug);
  }
  cachedSlugs = [...slugs].sort();
  return cachedSlugs;
}

/** Number of plans in `plans` that the app shows. */
export function countAppPlans(plans: readonly { slug: string }[]): number {
  return plans.reduce((sum, plan) => sum + (isPlanSoldInApp(plan.slug) ? 1 : 0), 0);
}

/**
 * Where the app sends someone who opens a plan page that is not in the Play
 * list: the plan's destination when it has plans in the app, otherwise home.
 */
export function appRedirectForUnlistedPlan(destinationSlug: string, destinationAppPlans: number): string {
  return destinationAppPlans > 0 ? `/destinations/${destinationSlug}` : "/";
}
