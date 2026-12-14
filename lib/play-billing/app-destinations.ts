/**
 * Countries sold inside the Android app: every country with products in the
 * Google Play list (play-catalogue.json). Countries of the tourist ranking
 * come first, in its order (PLAY_COUNTRY_RANKING: France, Spain, USA, China,
 * Türkiye, Italy...), then the others alphabetically. Multi-country regions
 * (PLAY_REGIONAL_CODES) are left out: they are not countries, and a code
 * such as "as" (Asia) must not be read as American Samoa.
 */
import { playCatalogueProductIds } from "@/lib/play-billing/play-catalogue";
import { isCountryPlanId, PLAY_COUNTRY_RANKING, PLAY_REGIONAL_CODES } from "@/lib/play-billing/selection";

export interface PlayCountry {
  /** ISO 3166-1 alpha-2, upper case. */
  code: string;
  /** The Play product IDs of this country's plans. */
  productIds: string[];
}

/** Country part of a Play product ID: "esim_fr_1_7" -> "fr". */
export function productAreaCode(productId: string): string | null {
  return productId.split("_")[1]?.toLowerCase() ?? null;
}

let cached: PlayCountry[] | null = null;

/** Every country with Play products: ranked countries first, then the rest alphabetically. */
export function playCountries(): PlayCountry[] {
  if (cached) return cached;
  const byArea = new Map<string, string[]>();
  for (const id of playCatalogueProductIds()) {
    const area = productAreaCode(id);
    // Regional products ("esim_af_21_10_30": Africa (21 areas)) share some codes with countries.
    if (!area || PLAY_REGIONAL_CODES.includes(area) || !isCountryPlanId(id)) continue;
    const list = byArea.get(area) ?? [];
    list.push(id);
    byArea.set(area, list);
  }
  const ranked = PLAY_COUNTRY_RANKING.filter((code) => byArea.has(code));
  const others = [...byArea.keys()].filter((code) => !PLAY_COUNTRY_RANKING.includes(code)).sort();
  cached = [...ranked, ...others].map((code) => ({
    code: code.toUpperCase(),
    productIds: [...byArea.get(code)!].sort(),
  }));
  return cached;
}

/** ISO codes sold in the app, upper case. */
export function playCountryCodes(): ReadonlySet<string> {
  return new Set(playCountries().map((country) => country.code));
}

/** Position in the tourist ranking (0 = France); countries outside it get the list's length. */
export function touristRank(code: string): number {
  const index = PLAY_COUNTRY_RANKING.indexOf(code.toLowerCase());
  return index === -1 ? PLAY_COUNTRY_RANKING.length : index;
}
