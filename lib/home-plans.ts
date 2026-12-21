import { shopScope } from "@/lib/app-shop";
import { APP_SHOP_SCOPES, type AppShopScope } from "@/lib/app-shop-types";
import { localizedCountryName, type Locale } from "@/lib/i18n/config";
import { touristRank } from "@/lib/play-billing/app-destinations";

/** One plan card under the home page's search bar. */
export interface HomePlanCard {
  slug: string;
  name: string;
  scope: AppShopScope;
  /** The country, two covered countries of a region, or none (a globe). */
  flags: string[];
  planCount: number;
  fromPriceMinor: number;
}

interface Destination {
  slug: string;
  name: string;
  countryCode: string;
  coverage?: string[];
  planCount: number;
  fromPriceMinor: number | null;
}

/** Cards per tab: a taste of each, the full lists have their own pages. */
export const HOME_PLAN_CARDS = 10;

/**
 * The first cards of each tab: the most visited countries, then the regions
 * and worldwide packages that cover the most countries. Only destinations with
 * plans and a real starting price.
 */
export function homePlanCards(destinations: Destination[], locale: Locale): HomePlanCard[] {
  const byVisits = (a: string, b: string) => touristRank(a) - touristRank(b);
  const sellable = destinations.filter((item) => item.planCount > 0 && item.fromPriceMinor !== null);
  return APP_SHOP_SCOPES.flatMap((scope) =>
    sellable
      .filter((item) => shopScope(item.countryCode) === scope)
      .sort(
        (a, b) =>
          (scope === "countries"
            ? byVisits(a.countryCode.trim(), b.countryCode.trim())
            : (b.coverage?.length ?? 0) - (a.coverage?.length ?? 0)) || a.name.localeCompare(b.name),
      )
      .slice(0, HOME_PLAN_CARDS)
      .map((item) => ({
        slug: item.slug,
        name: localizedCountryName(item.countryCode, locale, item.name),
        scope,
        flags:
          scope === "countries"
            ? [item.countryCode.trim().toUpperCase()]
            : scope === "regions"
              ? [...(item.coverage ?? [])].sort(byVisits).slice(0, 2)
              : [],
        planCount: item.planCount,
        fromPriceMinor: item.fromPriceMinor!,
      })),
  );
}
