/**
 * Which plans go into the Google Play catalogue. Google allows about 1,000
 * one-time products per app by default, so the app sells the plans of the
 * most-visited countries only.
 *
 * Ranking: international tourist arrivals (overnight visitors), UN Tourism
 * inbound arrivals dataset (September 2026 file), latest year per country.
 * Where that file has no 2023/2024 figure, the 2024 figure from UN Tourism's
 * International Tourism Highlights 2025 edition (as quoted on Wikipedia) was
 * used: France, China, Türkiye, Greece, Thailand, Malaysia, Netherlands, UAE,
 * Vietnam, Morocco, Egypt, Tunisia. Older figures: Croatia, Denmark,
 * Switzerland (2022), Ireland (2019). Codes are the plan slug's country part.
 */
export const PLAY_COUNTRY_RANKING: readonly string[] = [
  "fr", "es", "us", "cn", "tr", "it", "mx", "gb", "de", "jp",
  "gr", "th", "at", "sa", "pt", "my", "hk", "nl", "in", "ca",
  "pl", "ae", "vn", "ma", "kr", "mo", "eg", "hr", "dk", "id",
  "ro", "hu", "sg", "al", "ie", "kz", "tn", "be", "ch", "za",
  "do", "bh", "ar", "pr", "cl", "jo", "ge", "si", "no", "co",
];

/** Multi-country plans, tried in this order once the countries are placed; each is taken whole or not at all. */
export const PLAY_REGIONAL_CODES: readonly string[] = [
  "eu", "as", "na", "cb", "aunz", "usca", "jpkr", "cnjpkr", "sgmyth", "sgmyvnthid",
  "sgmy", "sea", "sas", "oce", "saaeqakwombh", "iesi", "aukus", "cnhk",
];

export const PLAY_CATALOGUE_LIMIT = 1000;

/** Country or region part of a plan slug: "esim-fr-3-30" -> "fr". */
export function planAreaCode(slug: string): string | null {
  const part = slug.split("-")[1];
  return part ? part.toLowerCase() : null;
}

export interface CatalogueSelection {
  /** Plan slugs chosen, sorted. */
  slugs: string[];
  countries: { code: string; plans: number }[];
  regional: { code: string; plans: number }[];
  /** First country that no longer fitted, if any. */
  stoppedAt: string | null;
}

/**
 * Walks the country ranking and takes ALL published plans of each country
 * while they fit within the limit; stops at the first country that does not
 * fit. Then adds whole regional groups that still fit.
 */
export function selectPlayCatalogue(
  plans: readonly { slug: string; status: string }[],
  options: { limit?: number; ranking?: readonly string[]; regional?: readonly string[] } = {},
): CatalogueSelection {
  const limit = options.limit ?? PLAY_CATALOGUE_LIMIT;
  const byArea = new Map<string, string[]>();
  for (const plan of plans) {
    if (plan.status !== "published") continue;
    const code = planAreaCode(plan.slug);
    if (!code) continue;
    byArea.set(code, [...(byArea.get(code) ?? []), plan.slug]);
  }
  const chosen: string[] = [];
  const countries: CatalogueSelection["countries"] = [];
  const regional: CatalogueSelection["regional"] = [];
  let stoppedAt: string | null = null;
  for (const code of options.ranking ?? PLAY_COUNTRY_RANKING) {
    const slugs = byArea.get(code) ?? [];
    if (slugs.length === 0) continue;
    if (chosen.length + slugs.length > limit) {
      stoppedAt = code;
      break;
    }
    chosen.push(...slugs);
    countries.push({ code, plans: slugs.length });
  }
  for (const code of options.regional ?? PLAY_REGIONAL_CODES) {
    const slugs = byArea.get(code) ?? [];
    if (slugs.length === 0 || chosen.length + slugs.length > limit) continue;
    chosen.push(...slugs);
    regional.push({ code, plans: slugs.length });
  }
  return { slugs: chosen.sort(), countries, regional, stoppedAt };
}
