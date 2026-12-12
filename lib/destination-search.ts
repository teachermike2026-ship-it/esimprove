/**
 * Destination autocomplete: country names in English, French, Spanish and
 * Arabic plus common names ("USA", "UK", "Maroc", "Turkey"), matched without
 * accents or Arabic letter variants. Pure functions: used on the server to
 * build the list and in the browser to filter it.
 */
import type { Locale } from "@/lib/i18n/config";

export const SEARCH_LOCALES: readonly Locale[] = ["en", "fr", "es", "ar"];

/** Minimum typed characters before suggestions appear. */
export const SEARCH_MIN_CHARS = 2;
export const SEARCH_MAX_SUGGESTIONS = 8;

export interface SearchDestination {
  /** Destination page slug (/destinations/<slug>). */
  slug: string;
  /** ISO 3166-1 alpha-2, upper case. */
  code: string;
  /** Name in the page's language. */
  label: string;
  /** Normalized names and aliases to match (see normalizeSearchText). */
  names: string[];
  /** Has products in the Google Play list: the only ones listed inside the Android app. */
  app: boolean;
  /** Position in the tourist ranking (lower first); destinations outside it sort after. */
  rank: number;
}

/** Common names that Intl.DisplayNames does not give, by ISO code. */
export const DESTINATION_ALIASES: Readonly<Record<string, readonly string[]>> = {
  US: ["USA", "US", "U.S.", "U.S.A.", "United States of America", "America", "Amérique", "EEUU", "EE. UU.", "Estados Unidos", "أمريكا", "امريكا", "الولايات المتحدة الأمريكية"],
  GB: ["UK", "U.K.", "Great Britain", "Britain", "England", "Scotland", "Wales", "Angleterre", "Grande-Bretagne", "Inglaterra", "Gran Bretaña", "بريطانيا", "إنجلترا", "انجلترا"],
  TR: ["Turkey", "Türkiye", "Turkiye", "Turquie", "Turquía", "تركيا"],
  MA: ["Morocco", "Maroc", "Marruecos", "المغرب"],
  AE: ["UAE", "U.A.E.", "Emirates", "Dubai", "Abu Dhabi", "EAU", "Émirats", "Emiratos", "الإمارات", "دبي"],
  NL: ["Holland", "Hollande", "Holanda", "هولندا"],
  KR: ["Korea", "South Korea", "Corée", "Corée du Sud", "Corea", "Corea del Sur", "كوريا"],
  CZ: ["Czech Republic", "Czechia", "République tchèque", "Chequia", "República Checa", "التشيك"],
  SA: ["KSA", "Saudi", "Saudi Arabia", "Arabie saoudite", "Arabia Saudita", "السعودية"],
  DE: ["Deutschland", "Allemagne", "Alemania", "ألمانيا"],
  ES: ["España", "Espagne", "إسبانيا", "اسبانيا"],
  CH: ["Suisse", "Schweiz", "Svizzera", "Suiza"],
  VN: ["Viet Nam", "Vietnam"],
  MO: ["Macau", "Macao", "ماكاو"],
  HK: ["Hong Kong", "هونغ كونغ"],
  CN: ["China", "Chine", "الصين"],
  GR: ["Greece", "Grèce", "Grecia", "Hellas", "اليونان"],
  JP: ["Japan", "Japon", "Japón", "Nippon", "اليابان"],
  IT: ["Italia", "Italie", "إيطاليا", "ايطاليا"],
  EG: ["Egypt", "Égypte", "Egipto", "مصر"],
  RU: ["Russia", "Russie", "Rusia", "روسيا"],
  IE: ["Ireland", "Éire", "Irlande", "Irlanda"],
  TH: ["Thailand", "Thaïlande", "Tailandia", "تايلاند"],
};

/** Lower case, no accents or Arabic diacritics, Arabic letter variants unified, no punctuation. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ـ/g, "") // tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[.'’`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Every name for one country: the four languages, the catalogue name and the aliases, normalized and de-duplicated. */
export function destinationSearchNames(code: string, catalogueName: string): string[] {
  const upper = code.toUpperCase();
  const raw: string[] = [catalogueName, ...(DESTINATION_ALIASES[upper] ?? [])];
  for (const locale of SEARCH_LOCALES) {
    try {
      const name = new Intl.DisplayNames([locale], { type: "region" }).of(upper);
      if (name) raw.push(name);
    } catch {
      // No ICU data for this language: the other names still match.
    }
  }
  return [...new Set(raw.map(normalizeSearchText).filter(Boolean))];
}

/** 0: a name starts with the query; 1: a word in a name starts with it; 2: a name contains it; null: no match. */
export function matchScore(names: readonly string[], query: string): number | null {
  let best: number | null = null;
  for (const name of names) {
    let score: number | null = null;
    if (name.startsWith(query)) score = 0;
    else if (name.split(" ").some((word) => word.startsWith(query))) score = 1;
    else if (name.includes(query)) score = 2;
    if (score !== null && (best === null || score < best)) best = score;
    if (best === 0) break;
  }
  return best;
}

/**
 * Suggestions for what the user typed: nothing under SEARCH_MIN_CHARS letters;
 * starts-with matches first, then contains; within each, the tourist ranking,
 * then the name. `appOnly` keeps only the destinations sold in the Android app.
 */
export function suggestDestinations(
  destinations: readonly SearchDestination[],
  typed: string,
  options: { appOnly?: boolean; limit?: number; locale?: string } = {},
): SearchDestination[] {
  const query = normalizeSearchText(typed);
  if ([...query.replace(/ /g, "")].length < SEARCH_MIN_CHARS) return [];
  const scored: { destination: SearchDestination; score: number }[] = [];
  for (const destination of destinations) {
    if (options.appOnly && !destination.app) continue;
    const score = matchScore(destination.names, query);
    if (score !== null) scored.push({ destination, score });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      a.destination.rank - b.destination.rank ||
      a.destination.label.localeCompare(b.destination.label, options.locale),
  );
  return scored.slice(0, options.limit ?? SEARCH_MAX_SUGGESTIONS).map((entry) => entry.destination);
}
