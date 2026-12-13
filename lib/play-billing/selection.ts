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

/** Data allowances wanted per destination, in GB: one plan near each. */
export const PLAY_TARGET_GB: readonly number[] = [5, 10, 15, 20];

/** Validity wanted: 15 days, else 14, else 30, else the nearest to 15. */
export const PLAY_VALIDITY_PREFERENCE: readonly number[] = [15, 14, 30];
export const PLAY_TARGET_DAYS = 15;

/** A plan as the per-destination selection reads it. */
export interface SelectablePlan {
  slug: string;
  status: string;
  name?: string;
  costMinor?: number;
  /** From the database; plan exports without it fall back to the name ("France 5 GB · 30 days"). */
  dataMb?: number;
  validityDays?: number;
}

/** Data (GB) and validity (days) of a plan, or null for daily, unlimited or unreadable plans. */
export function planShape(plan: SelectablePlan): { gb: number; days: number } | null {
  const parts = plan.slug.toLowerCase().split("-");
  if (parts.includes("daily") || parts.includes("unl") || /unlimited/i.test(plan.name ?? "")) return null;
  let gb: number | null = null;
  let days: number | null = null;
  if (typeof plan.dataMb === "number" && typeof plan.validityDays === "number") {
    gb = plan.dataMb / 1000;
    days = plan.validityDays;
  } else {
    const match = /(\d+(?:\.\d+)?)\s*(GB|MB)\s*·\s*(\d+)\s*days?\s*$/i.exec(plan.name ?? "");
    if (match) {
      gb = Number(match[1]) / (match[2].toUpperCase() === "MB" ? 1000 : 1);
      days = Number(match[3]);
    }
  }
  if (gb === null || days === null || !(gb > 0) || days <= 1) return null;
  return { gb, days };
}

/** A standard plan: nothing after the area code but numbers (no "-premium", "-nonhkip"...). */
export function isStandardPlanSlug(slug: string): boolean {
  return slug.split("-").slice(2).every((part) => /^\d+$/.test(part));
}

function validityKey(days: number): [number, number, number] {
  const preferred = PLAY_VALIDITY_PREFERENCE.indexOf(days);
  return [preferred === -1 ? PLAY_VALIDITY_PREFERENCE.length : preferred, Math.abs(days - PLAY_TARGET_DAYS), -days];
}

function compareKeys(a: readonly (number | string)[], b: readonly (number | string)[]): number {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}

export interface DestinationPick {
  code: string;
  /** One per target GB, at most 4: slug, target and what was taken. */
  plans: { slug: string; targetGb: number; gb: number; days: number }[];
}

export interface PerDestinationSelection {
  slugs: string[];
  destinations: DestinationPick[];
  /** Destinations with fewer than PLAY_TARGET_GB.length plans (0 when only daily plans exist). */
  fewer: { code: string; plans: number }[];
  /** First destination that no longer fitted within the limit, if any. */
  stoppedAt: string | null;
}

/**
 * Every destination, up to 4 plans each: for each target (about 5, 10, 15
 * and 20 GB) the nearest data allowance not already taken for that
 * destination (the larger one on a tie), then the validity closest to 15
 * days (15, else 14, else 30, else the nearest). No daily or unlimited plans.
 * A standard plan wins over network variants, then the lower supplier cost.
 * Destinations are taken in tourist-ranking order, then regions, then the
 * rest alphabetically, while they fit within the limit.
 */
export function selectPlayCataloguePerDestination(
  plans: readonly SelectablePlan[],
  options: { limit?: number; targets?: readonly number[]; ranking?: readonly string[]; regional?: readonly string[] } = {},
): PerDestinationSelection {
  const limit = options.limit ?? PLAY_CATALOGUE_LIMIT;
  const targets = options.targets ?? PLAY_TARGET_GB;
  const ranking = options.ranking ?? PLAY_COUNTRY_RANKING;
  const regional = options.regional ?? PLAY_REGIONAL_CODES;
  const areas = new Set<string>();
  const pool = new Map<string, { slug: string; gb: number; days: number; cost: number; standard: boolean }[]>();
  for (const plan of plans) {
    if (plan.status !== "published") continue;
    const code = planAreaCode(plan.slug);
    if (!code) continue;
    areas.add(code);
    const shape = planShape(plan);
    if (!shape) continue;
    const list = pool.get(code) ?? [];
    list.push({ slug: plan.slug, ...shape, cost: plan.costMinor ?? Number.MAX_SAFE_INTEGER, standard: isStandardPlanSlug(plan.slug) });
    pool.set(code, list);
  }
  const order = [
    ...ranking.filter((code) => areas.has(code)),
    ...regional.filter((code) => areas.has(code) && !ranking.includes(code)),
    ...[...areas].filter((code) => !ranking.includes(code) && !regional.includes(code)).sort(),
  ];
  const chosen: string[] = [];
  const destinations: DestinationPick[] = [];
  const fewer: PerDestinationSelection["fewer"] = [];
  let stoppedAt: string | null = null;
  for (const code of order) {
    const candidates = pool.get(code) ?? [];
    const picks: DestinationPick["plans"] = [];
    for (const target of targets) {
      const taken = new Set(picks.map((pick) => pick.gb));
      const sizes = [...new Set(candidates.map((c) => c.gb))]
        .filter((gb) => !taken.has(gb))
        .sort((a, b) => compareKeys([Math.abs(a - target), -a], [Math.abs(b - target), -b]));
      if (sizes.length === 0) break;
      const best = candidates
        .filter((c) => c.gb === sizes[0])
        .sort((a, b) =>
          compareKeys([...validityKey(a.days), a.standard ? 0 : 1, a.cost, a.slug], [...validityKey(b.days), b.standard ? 0 : 1, b.cost, b.slug]),
        )[0];
      picks.push({ slug: best.slug, targetGb: target, gb: best.gb, days: best.days });
    }
    if (chosen.length + picks.length > limit) {
      stoppedAt = code;
      break;
    }
    chosen.push(...picks.map((pick) => pick.slug));
    destinations.push({ code, plans: picks });
    if (picks.length < targets.length) fewer.push({ code, plans: picks.length });
  }
  return { slugs: chosen.sort(), destinations, fewer, stoppedAt };
}
