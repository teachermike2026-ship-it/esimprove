/**
 * Texts, prices and search of the Android app's Shop screen
 * (components/app-shop/). Pure functions, safe in the browser.
 */
import type { AppPlanTranslate } from "@/lib/app-plan-line";
import type { AppShopDestination, AppShopPlan } from "@/lib/app-shop-types";
import { destinationPlaces, nameOrPlaceScore, normalizeSearchText, typoDistance } from "@/lib/destination-search";
import { localeIntl, type Locale } from "@/lib/i18n/config";
import { formatMoney } from "@/lib/money";
import { cheapestPlayPrice, formatPlayPrice, type PlayPrice } from "@/lib/play-billing/client-prices";

export type PlayPrices = ReadonlyMap<string, PlayPrice>;

/** Keeps "5 GB" and "$4.09" left to right inside Arabic sentences. */
export function ltr(text: string): string {
  return `⁦${text}⁩`;
}

export function plansPhrase(t: AppPlanTranslate, count: number): string {
  if (count === 1) return t("appShop.plansOne");
  if (count === 2) return t("appShop.plansTwo");
  return t(count <= 10 ? "appShop.plansFew" : "appShop.plansMany", { count });
}

export function planDataText(t: AppPlanTranslate, plan: Pick<AppShopPlan, "kind" | "data">): string {
  if (plan.kind === "unlimited") return t("appShop.unlimited");
  return plan.kind === "daily" ? t("appShop.perDay", { data: ltr(plan.data) }) : ltr(plan.data);
}

/**
 * The price to show: Google Play's for plans sold through Google Play, the
 * website's where the app sells through the website's checkout, otherwise null
 * (then only data and days are shown).
 */
export function planPriceText(plan: AppShopPlan, prices: PlayPrices, locale: Locale): string | null {
  if (plan.productId) {
    const price = prices.get(plan.productId);
    return price ? formatPlayPrice(price, locale) : null;
  }
  return plan.priceMinor !== undefined ? formatMoney(plan.priceMinor, plan.currency, localeIntl(locale)) : null;
}

/** The lowest price of the plans on the card, or null when no price may be shown. */
export function fromPriceText(destination: AppShopDestination, prices: PlayPrices, locale: Locale): string | null {
  const google = cheapestPlayPrice(destination.plans.flatMap((plan) => (plan.productId && prices.get(plan.productId)) || []));
  if (google) return formatPlayPrice(google, locale);
  const website = destination.plans.filter((plan) => plan.priceMinor !== undefined);
  if (website.length === 0) return null;
  return planPriceText(
    website.reduce((best, plan) => (plan.priceMinor! < best.priceMinor! ? plan : best)),
    prices,
    locale,
  );
}

/**
 * Matches for the search box among countries, regions and global plans, best
 * match first. Also finds a country by its cities ("bali") and, when nothing
 * else matches, by a small spelling mistake ("turky"), like the website.
 */
export function searchShop(destinations: readonly AppShopDestination[], typed: string): AppShopDestination[] {
  const query = normalizeSearchText(typed);
  if (!query) return [];
  const places = (destination: AppShopDestination) =>
    destination.scope === "countries" ? destinationPlaces(destination.flags[0] ?? "") : [];
  const scoreAll = (score: (destination: AppShopDestination) => number | null) =>
    destinations.flatMap((destination, index) => {
      const value = score(destination);
      return value === null ? [] : [{ destination, index, score: value }];
    });
  let scored = scoreAll((destination) => nameOrPlaceScore(destination.names, places(destination), query));
  if (!scored.length) scored = scoreAll((destination) => typoDistance([...destination.names, ...places(destination)], query));
  return scored
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((entry) => entry.destination);
}
