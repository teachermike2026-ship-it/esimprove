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
  US: ["USA", "US", "U.S.", "U.S.A.", "United States of America", "America", "Amérique", "EEUU", "EE. UU.", "Estados Unidos", "أمريكا", "امريكا", "الولايات المتحدة الأمريكية", "Nueva York"],
  GB: ["UK", "U.K.", "Great Britain", "Britain", "England", "Scotland", "Wales", "Angleterre", "Grande-Bretagne", "Inglaterra", "Gran Bretaña", "بريطانيا", "إنجلترا", "انجلترا", "Edimburgo", "Édimbourg"],
  TR: ["Turkey", "Türkiye", "Turkiye", "Turquie", "Turquía", "تركيا", "Estambul"],
  MA: ["Morocco", "Maroc", "Marruecos", "المغرب"],
  AE: ["UAE", "U.A.E.", "Emirates", "Dubai", "Abu Dhabi", "EAU", "Émirats", "Emiratos", "الإمارات", "دبي"],
  NL: ["Holland", "Hollande", "Holanda", "هولندا"],
  KR: ["Korea", "South Korea", "Corée", "Corée du Sud", "Corea", "Corea del Sur", "كوريا", "Seul"],
  CZ: ["Czech Republic", "Czechia", "République tchèque", "Chequia", "República Checa", "التشيك", "Praga"],
  SA: ["KSA", "Saudi", "Saudi Arabia", "Arabie saoudite", "Arabia Saudita", "السعودية"],
  DE: ["Deutschland", "Allemagne", "Alemania", "ألمانيا"],
  ES: ["España", "Espagne", "إسبانيا", "اسبانيا", "Séville", "Majorque"],
  CH: ["Suisse", "Schweiz", "Svizzera", "Suiza", "Ginebra"],
  VN: ["Viet Nam", "Vietnam"],
  MO: ["Macau", "Macao", "ماكاو"],
  HK: ["Hong Kong", "هونغ كونغ"],
  CN: ["China", "Chine", "الصين", "Pekin", "Pékin"],
  GR: ["Greece", "Grèce", "Grecia", "Hellas", "اليونان", "Atenas", "Athènes"],
  JP: ["Japan", "Japon", "Japón", "Nippon", "اليابان", "Tokio"],
  IT: ["Italia", "Italie", "إيطاليا", "ايطاليا", "Venecia", "Florencia", "Florence"],
  EG: ["Egypt", "Égypte", "Egipto", "مصر", "El Cairo", "Le Caire"],
  RU: ["Russia", "Russie", "Rusia", "روسيا"],
  IE: ["Ireland", "Éire", "Irlande", "Irlanda"],
  TH: ["Thailand", "Thaïlande", "Tailandia", "تايلاند"],
};

/** Cities and islands people type instead of the country, by ISO code. */
export const DESTINATION_PLACES: Readonly<Record<string, readonly string[]>> = {
  GB: ["London", "Londres", "لندن", "Manchester", "Edinburgh", "Liverpool"],
  FR: ["Paris", "باريس", "Nice", "Lyon", "Marseille"],
  ES: ["Barcelona", "Barcelone", "برشلونة", "Madrid", "مدريد", "Ibiza", "Mallorca", "Majorca", "Tenerife", "Seville", "Malaga"],
  IT: ["Rome", "Roma", "روما", "Milan", "Milano", "Venice", "Venise", "Florence", "Sicily", "Naples"],
  US: ["New York", "نيويورك", "Los Angeles", "Miami", "Las Vegas", "Orlando", "San Francisco", "Hawaii", "Chicago"],
  TR: ["Istanbul", "إسطنبول", "اسطنبول", "Antalya", "أنطاليا", "Cappadocia", "Bodrum", "Izmir"],
  AE: ["Sharjah", "الشارقة", "أبوظبي", "أبو ظبي"],
  SA: ["Mecca", "Makkah", "مكة", "Medina", "Madinah", "المدينة المنورة", "Riyadh", "الرياض", "Jeddah", "جدة"],
  ID: ["Bali", "بالي", "Jakarta", "Lombok"],
  TH: ["Bangkok", "بانكوك", "Phuket", "بوكيت", "Chiang Mai", "Koh Samui", "Pattaya"],
  JP: ["Tokyo", "طوكيو", "Osaka", "Kyoto", "Okinawa", "Sapporo"],
  KR: ["Seoul", "سيول", "Busan", "Jeju"],
  CN: ["Beijing", "بكين", "Shanghai", "شنغهاي", "Shenzhen", "Guangzhou"],
  VN: ["Hanoi", "Ho Chi Minh", "Saigon", "Da Nang"],
  MY: ["Kuala Lumpur", "كوالالمبور", "Langkawi", "Penang"],
  PH: ["Manila", "Cebu", "Boracay"],
  IN: ["Delhi", "New Delhi", "Mumbai", "Goa", "Bangalore"],
  LK: ["Colombo"],
  EG: ["Cairo", "القاهرة", "Sharm El Sheikh", "شرم الشيخ", "Hurghada", "الغردقة"],
  MA: ["Marrakech", "Marrakesh", "مراكش", "Casablanca", "الدار البيضاء", "Agadir", "Tangier"],
  TN: ["Tunis", "Djerba"],
  TZ: ["Zanzibar"],
  ZA: ["Cape Town", "Johannesburg"],
  DE: ["Berlin", "برلين", "Munich", "Frankfurt", "Hamburg"],
  NL: ["Amsterdam", "أمستردام", "Rotterdam"],
  BE: ["Brussels", "Bruxelles", "Bruselas"],
  AT: ["Vienna", "Wien", "فيينا", "Salzburg", "Viena", "Vienne"],
  CH: ["Zurich", "Geneva", "Genève", "جنيف"],
  PT: ["Lisbon", "Lisbonne", "Lisboa", "لشبونة", "Porto", "Madeira", "Algarve"],
  GR: ["Athens", "أثينا", "Santorini", "Mykonos", "Crete", "Rhodes"],
  CZ: ["Prague", "Praha", "براغ"],
  HU: ["Budapest"],
  PL: ["Warsaw", "Krakow", "Varsovia", "Varsovie", "Cracovia", "Cracovie"],
  IE: ["Dublin"],
  DK: ["Copenhagen", "Copenhague"],
  SE: ["Stockholm", "Estocolmo"],
  NO: ["Oslo"],
  IS: ["Reykjavik"],
  HR: ["Dubrovnik", "Split"],
  MX: ["Cancun", "Tulum", "Mexico City"],
  BR: ["Rio de Janeiro", "Sao Paulo"],
  AR: ["Buenos Aires"],
  DO: ["Punta Cana"],
  CA: ["Toronto", "Vancouver", "Montreal"],
  AU: ["Sydney", "Melbourne", "Brisbane"],
  NZ: ["Auckland", "Queenstown"],
  QA: ["Doha", "الدوحة"],
  JO: ["Amman", "Petra"],
  GE: ["Tbilisi", "Batumi"],
  AZ: ["Baku", "باكو"],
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

/** Letters added, removed, changed or swapped to turn `a` into `b`; stops above `limit`. */
function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + change);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, beforeLast[j - 2]! + 1);
      row.push(best);
    }
    if (Math.min(...row) > limit) return limit + 1;
    beforeLast = last;
    last = row;
  }
  return last[b.length]!;
}

/**
 * A small spelling mistake in a name ("turky", "japn"): the number of letters
 * that differ, or null. The first letter must be right; one mistake from four
 * letters, two from eight.
 */
export function typoDistance(names: readonly string[], query: string): number | null {
  if (query.length < 4) return null;
  const limit = query.length >= 8 ? 2 : 1;
  let best = limit + 1;
  for (const name of names) {
    if (name[0] === query[0]) best = Math.min(best, editDistance(name, query, limit));
  }
  return best <= limit ? best : null;
}

/** The country's cities and islands people search for, normalized. */
export function destinationPlaces(code: string): string[] {
  return (DESTINATION_PLACES[code.trim().toUpperCase()] ?? []).map(normalizeSearchText);
}

/** `matchScore`, plus cities and islands from three letters (1.5: after names that start with the text). */
export function nameOrPlaceScore(names: readonly string[], places: readonly string[], query: string): number | null {
  const score = matchScore(names, query);
  if (score === 0 || score === 1) return score;
  return query.length >= 3 && places.some((place) => place.startsWith(query)) ? 1.5 : score;
}

/**
 * Suggestions for what the user typed: nothing under SEARCH_MIN_CHARS letters;
 * starts-with matches first, then contains; within each, the tourist ranking,
 * then the name; then cities and islands (from three letters); a spelling
 * mistake is only considered when nothing else matches. `appOnly` keeps only the destinations sold in the Android app.
 */
export function suggestDestinations(
  destinations: readonly SearchDestination[],
  typed: string,
  options: { appOnly?: boolean; limit?: number; locale?: string } = {},
): SearchDestination[] {
  const query = normalizeSearchText(typed);
  if ([...query.replace(/ /g, "")].length < SEARCH_MIN_CHARS) return [];
  const listed = destinations.filter((destination) => !options.appOnly || destination.app);
  const scoreAll = (score: (destination: SearchDestination) => number | null) =>
    listed.flatMap((destination) => {
      const value = score(destination);
      return value === null ? [] : [{ destination, score: value }];
    });
  let scored = scoreAll((destination) => nameOrPlaceScore(destination.names, destinationPlaces(destination.code), query));
  if (!scored.length) scored = scoreAll((destination) => typoDistance([...destination.names, ...destinationPlaces(destination.code)], query));
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      a.destination.rank - b.destination.rank ||
      a.destination.label.localeCompare(b.destination.label, options.locale),
  );
  return scored.slice(0, options.limit ?? SEARCH_MAX_SUGGESTIONS).map((entry) => entry.destination);
}
