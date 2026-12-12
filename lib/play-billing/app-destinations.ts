/**
 * Countries sold inside the Android app: those with products in the Google
 * Play list (play-catalogue.json), in the tourist ranking used to choose that
 * list (PLAY_COUNTRY_RANKING: France, Spain, USA, China, Türkiye, Italy...).
 */
import { playCatalogueProductIds } from "@/lib/play-billing/play-catalogue";
import { PLAY_COUNTRY_RANKING } from "@/lib/play-billing/selection";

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

/** Every country with Play products, in tourist-ranking order. */
export function playCountries(): PlayCountry[] {
  if (cached) return cached;
  const byArea = new Map<string, string[]>();
  for (const id of playCatalogueProductIds()) {
    const area = productAreaCode(id);
    if (!area) continue;
    const list = byArea.get(area) ?? [];
    list.push(id);
    byArea.set(area, list);
  }
  cached = PLAY_COUNTRY_RANKING.filter((code) => byArea.has(code)).map((code) => ({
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
