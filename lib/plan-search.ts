/**
 * What a visitor means by a search: "uk" is the United Kingdom (not Ukraine),
 * "dubai" the United Arab Emirates, "turky" Türkiye, "تركيا" Türkiye. Uses the
 * same names as the search box suggestions (lib/destination-search.ts).
 */
import type { DestinationSummary } from "@/lib/catalog";
import {
  destinationSearchNames,
  DESTINATION_PLACES,
  matchScore,
  normalizeSearchText,
  SEARCH_MIN_CHARS,
  typoDistance,
} from "@/lib/destination-search";
import { isCountryCode } from "@/lib/flags";
import { touristRank } from "@/lib/play-billing/app-destinations";

export interface PlanSearch {
  /** Matching destinations, best first. Empty: search the plan texts instead. */
  destinations: DestinationSummary[];
  /** The one destination the visitor clearly meant, if any. */
  best: DestinationSummary | null;
  /** "5 GB" in the search: the plan sizes to keep, in MB. */
  dataMb: { min: number; max: number } | null;
}

const MAX_QUERY = 60;
const MAX_DESTINATIONS = 8;
/** Words that say nothing about the place. */
const FILLER = new Set(["esim", "esims", "sim", "plan", "plans", "travel", "for", "in", "pour", "para", "شريحه", "الي"]);

function searchedSize(query: string): { rest: string; dataMb: PlanSearch["dataMb"] } {
  const match = /(\d+(?:[.,]\d+)?)\s*(gb|go|mb|mo)\b/i.exec(query);
  if (!match) return { rest: query, dataMb: null };
  const amount = Number(match[1]!.replace(",", "."));
  const giga = /^g/i.test(match[2]!);
  // The catalogue stores 1 GB as 1000 or 1024 MB.
  return {
    rest: query.replace(match[0], " "),
    dataMb: giga ? { min: Math.floor(amount * 1000), max: Math.ceil(amount * 1024) } : { min: amount, max: amount },
  };
}

export function resolvePlanSearch(
  typed: string,
  all: readonly DestinationSummary[],
  /** Region names in the page's language: slug to name ("europe" to "أوروبا"). */
  regionNames: ReadonlyMap<string, string> = new Map(),
): PlanSearch {
  const { rest, dataMb } = searchedSize(typed.slice(0, MAX_QUERY));
  let query = normalizeSearchText(rest)
    .split(" ")
    .filter((word) => !FILLER.has(word))
    .join(" ");
  if ([...query.replace(/ /g, "")].length < SEARCH_MIN_CHARS) return { destinations: [], best: null, dataMb };

  for (const [slug, name] of regionNames) {
    if (normalizeSearchText(name) === query) query = slug.replace(/-/g, " ");
  }

  const entries = all
    .filter((destination) => destination.planCount > 0)
    .map((destination) => {
      const code = destination.countryCode.toUpperCase();
      const country = isCountryCode(code);
      return {
        destination,
        names: country ? destinationSearchNames(code, destination.name) : [normalizeSearchText(destination.name)],
        places: country ? (DESTINATION_PLACES[code] ?? []).map(normalizeSearchText) : [],
        rank: country ? touristRank(code) : Number.MAX_SAFE_INTEGER,
      };
    });
  type Entry = (typeof entries)[number];
  const ranked = (score: (entry: Entry) => number | null) =>
    entries
      .map((entry) => ({ ...entry, score: score(entry) }))
      .filter((entry): entry is Entry & { score: number } => entry.score !== null)
      .sort((a, b) => a.score - b.score || a.rank - b.rank || a.destination.name.localeCompare(b.destination.name));

  // 0: exact name; 1: city or island; 2: a name starts with it; 3: a word does.
  let found = ranked(({ names, places }) => {
    if (names.includes(query)) return 0;
    if (places.includes(query)) return 1;
    const score = matchScore(names, query);
    if (score === 0 || score === 1) return score + 2;
    return query.length >= 3 && places.some((place) => place.startsWith(query)) ? 4 : null;
  });
  // Nothing: the text inside a name, then a small spelling mistake.
  if (!found.length && query.length >= 4) found = ranked(({ names }) => (matchScore(names, query) === null ? null : 5));
  if (!found.length) found = ranked(({ names, places }) => typoDistance([...names, ...places], query));

  const exact = found.filter((entry) => entry.score <= 1);
  const best = found.length === 1 ? found[0]! : exact.length === 1 ? exact[0]! : null;
  return {
    destinations: found.slice(0, MAX_DESTINATIONS).map((entry) => entry.destination),
    best: best?.destination ?? null,
    dataMb,
  };
}
