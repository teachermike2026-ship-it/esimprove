/**
 * Data for the Android app's Shop screen (components/app-shop/): every
 * destination with its plans, in the visitor's language, small enough to load
 * once. The website never loads it.
 *
 * Prices follow the app's rule (app/android-app.css, [data-app-price]): where
 * the website's prices are hidden in the app (play_billing, website_only), this
 * data carries none, and the screen shows only Google Play's own prices.
 */
import type { AndroidPurchaseMode } from "@/lib/android-app";
import type { AppShopPlanRow, DestinationSummary } from "@/lib/catalog";
import { appDataLabel, type AppPlanKind } from "@/lib/app-plan-line";
import { APP_SHOP_SCOPES, type AppShopDestination, type AppShopScope, type AppShopStart } from "@/lib/app-shop-types";
import { destinationSearchNames, normalizeSearchText } from "@/lib/destination-search";
import { isCountryCode, isGlobalCode } from "@/lib/flags";
import { localeIntl, localizedCountryName, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { createTranslator } from "@/lib/i18n/translate";
import { PICK_LABELS, pickPlans } from "@/lib/plan-picks";
import { planTags } from "@/lib/plan-traits";
import { isPlanSoldInApp } from "@/lib/play-billing/app-listing";
import { touristRank } from "@/lib/play-billing/app-destinations";
import { isInPlayCatalogue } from "@/lib/play-billing/play-catalogue";
import { playProductIdForSlug } from "@/lib/play-billing/products";

/** Most plans a card lists; the country page has them all. */
export const APP_SHOP_MAX_PLANS = 6;
/** From this many listed plans, up to three carry a "Short trip" style label. */
const LABEL_MIN_PLANS = 3;

export function shopScope(countryCode: string): AppShopScope {
  if (isCountryCode(countryCode)) return "countries";
  return isGlobalCode(countryCode) ? "global" : "regions";
}

/** Operators from "Orange (5G), Movistar (4G) and 3 more": unique names, plus the uncounted rest. */
export function shopNetworks(summaries: readonly string[]): { names: string[]; more: number } {
  const names = new Set<string>();
  let unnamed = 0;
  for (const summary of summaries) {
    const rest = /\s+and (\d+) more\s*$/i.exec(summary);
    if (rest) unnamed = Math.max(unnamed, Number(rest[1]));
    for (const part of summary.slice(0, rest ? rest.index : undefined).split(/[,;]/)) {
      const name = part.replace(/\s*\([^)]*\)\s*$/, "").trim();
      if (name) names.add(name);
    }
  }
  const shown = [...names].slice(0, 2);
  return { names: shown, more: names.size - shown.length + unnamed };
}

/** "4G/5G" from the supplier's "Network: 4G/5G" lines; 3G is left out when something faster exists. */
export function shopSpeed(features: readonly string[][]): string {
  const speeds = new Set<string>();
  for (const list of features) {
    for (const feature of list) {
      if (feature.startsWith("Network:")) for (const speed of feature.match(/[345]G/g) ?? []) speeds.add(speed);
    }
  }
  if (speeds.size > 1) speeds.delete("3G");
  return [...speeds].sort().join("/");
}

export function shopStart(features: readonly string[]): AppShopStart {
  if (features.some((feature) => /^Validity starts on first connection/.test(feature))) return "connect";
  if (features.some((feature) => /^Validity starts when the eSIM is installed/.test(feature))) return "install";
  return null;
}

/**
 * The plan that gets the "Popular" badge: the one closest to 5 GB that lasts at
 * least a week, our suggestion for a usual trip. It is a fixed rule, not a
 * sales figure. Destinations with one plan get no badge.
 */
export function popularPlanSlug(plans: readonly { slug: string; dataMb: number; days: number; kind: AppPlanKind }[]): string | null {
  if (plans.length < 2) return null;
  const distance = (plan: { dataMb: number }) => Math.abs(Math.log(plan.dataMb / 5120));
  const candidates = plans.filter((plan) => plan.kind === "data" && plan.days >= 7 && plan.dataMb > 0);
  return [...candidates].sort((a, b) => distance(a) - distance(b) || b.days - a.days)[0]?.slug ?? null;
}

/** The plans a card lists: the app's own selection first, always with the cheapest, at most APP_SHOP_MAX_PLANS. */
function listedPlans(rows: readonly AppShopPlanRow[]): AppShopPlanRow[] {
  if (rows.length <= APP_SHOP_MAX_PLANS) return [...rows];
  const byPrice = [...rows].sort((a, b) => a.priceMinor - b.priceMinor);
  const ordered = [byPrice[0]!, ...byPrice.slice(1).filter((row) => isPlanSoldInApp(row.slug)), ...byPrice.slice(1)];
  return [...new Set(ordered)].slice(0, APP_SHOP_MAX_PLANS);
}

export function buildAppShop(
  destinations: readonly DestinationSummary[],
  rows: readonly AppShopPlanRow[],
  locale: Locale,
  mode: AndroidPurchaseMode,
): AppShopDestination[] {
  const play = mode === "play_billing";
  const websitePrices = mode === "in_app" || mode === "whop_only";
  const t = createTranslator(getDictionary(locale) as Record<string, string>);
  const byDestination = new Map<string, AppShopPlanRow[]>();
  for (const row of rows) {
    if (play && !isPlanSoldInApp(row.slug)) continue;
    const list = byDestination.get(row.destinationId);
    if (list) list.push(row);
    else byDestination.set(row.destinationId, [row]);
  }

  const result: (AppShopDestination & { rank: number })[] = [];
  for (const destination of destinations) {
    const all = byDestination.get(destination.id);
    if (!all) continue;
    const scope = shopScope(destination.countryCode);
    const code = destination.countryCode.trim().toUpperCase();
    const name = localizedCountryName(destination.countryCode, locale, destination.name);
    const picked = listedPlans(all).sort((a, b) => a.dataMb - b.dataMb || a.validityDays - b.validityDays);
    const popular = popularPlanSlug(
      picked.map((row) => ({ slug: row.slug, dataMb: row.dataMb, days: row.validityDays, kind: row.kind })),
    );
    const labels = new Map(pickPlans(picked, LABEL_MIN_PLANS).map((pick) => [pick.plan.id, t(PICK_LABELS[pick.kind])]));
    const networks = shopNetworks(all.map((row) => row.networkSummary));
    result.push({
      slug: destination.slug,
      name,
      scope,
      flags:
        scope === "countries"
          ? [code]
          : scope === "regions"
            ? [...(destination.coverage ?? [])].sort((a, b) => touristRank(a) - touristRank(b)).slice(0, 2)
            : [],
      names:
        scope === "countries"
          ? destinationSearchNames(code, destination.name)
          : [...new Set([normalizeSearchText(name), normalizeSearchText(destination.name)])],
      planCount: all.length,
      networks: networks.names,
      moreNetworks: networks.more,
      speed: shopSpeed(all.map((row) => row.features)),
      hotspot: all.every((row) => row.features.some((feature) => /^(?:hotspot|tethering)\b.*\b(?:allowed|supported|included)\b/i.test(feature))),
      plans: picked.map((row) => {
        const productId = play ? playProductIdForSlug(row.slug) : null;
        const label = labels.get(row.id);
        const tags = planTags(t, { name: row.name ?? "", destinationName: destination.name, features: row.features });
        return {
          id: row.id,
          slug: row.slug,
          data: row.kind === "unlimited" ? "" : appDataLabel(row.dataMb),
          kind: row.kind,
          days: row.validityDays,
          start: shopStart(row.features),
          popular: row.slug === popular,
          ...(label ? { label } : {}),
          ...(tags.length > 0 ? { tags } : {}),
          ...(productId && isInPlayCatalogue(productId) ? { productId } : {}),
          ...(websitePrices ? { priceMinor: row.priceMinor, currency: row.currency } : {}),
        };
      }),
      rank: scope === "countries" ? touristRank(code) : 0,
    });
  }
  const collator = new Intl.Collator(localeIntl(locale));
  result.sort(
    (a, b) =>
      APP_SHOP_SCOPES.indexOf(a.scope) - APP_SHOP_SCOPES.indexOf(b.scope) || a.rank - b.rank || collator.compare(a.name, b.name),
  );
  return result.map((entry) => {
    const { rank, ...destination } = entry;
    void rank;
    return destination;
  });
}
