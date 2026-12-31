/**
 * Search titles for the five countries people look up most on Bing
 * (Bing Keyword Research, 17 Sep - 14 Dec 2026: China 2.3K, USA 1.7K,
 * Japan 1.5K, Thailand 1.2K, Vietnam 721 impressions). English only; prices
 * and counts come from the live catalogue.
 */
export interface DestinationSeoValues {
  count: number;
  price: string;
  minData: string;
  maxData: string;
  minDays: number;
  maxDays: number;
}

const TOP_COUNTRY_NAMES: Readonly<Record<string, { name: string; h1: string }>> = {
  "china-mainland": { name: "China", h1: "China eSIM: prepaid travel data plans" },
  "united-states": { name: "USA", h1: "USA eSIM: prepaid travel data plans" },
  japan: { name: "Japan", h1: "Japan eSIM: prepaid travel data plans" },
  thailand: { name: "Thailand", h1: "Thailand eSIM: prepaid travel data plans" },
  vietnam: { name: "Vietnam", h1: "Vietnam eSIM: prepaid travel data plans" },
};

export function topCountryHeading(slug: string, locale: string): string | null {
  return locale === "en" ? (TOP_COUNTRY_NAMES[slug]?.h1 ?? null) : null;
}

export function topCountrySeo(slug: string, locale: string, values: DestinationSeoValues): { title: string; description: string } | null {
  const country = locale === "en" ? TOP_COUNTRY_NAMES[slug] : undefined;
  if (!country) return null;
  return {
    title: `${country.name} eSIM from ${values.price}: ${values.count} Data Plans`,
    description: `Find the best eSIM for ${country.name}: compare ${values.count} prepaid plans from ${values.price}, ${values.minData} to ${values.maxData}, ${values.minDays} to ${values.maxDays} days. QR code online. Keep your own number.`,
  };
}

export const MAX_DESCRIPTION_LENGTH = 165;

/**
 * Regional bundles have long names ("Singapore & Malaysia & Vietnam & ..."),
 * which push the description past what search results show. Whole sentences are
 * dropped from the end until it fits; the first sentence always stays.
 */
export function fitDescription(description: string): string {
  let text = description;
  while (text.length > MAX_DESCRIPTION_LENGTH) {
    const end = text.slice(0, -1).lastIndexOf(". ");
    if (end === -1) break;
    text = text.slice(0, end + 1);
  }
  return text;
}

export const MAX_TITLE_LENGTH = 70;

/**
 * Bing reports titles over 70 characters as too long. First choice that fits
 * with " | Esimprove" wins; the last one is used without the brand.
 */
export function fitTitle(candidates: string[], brandSuffix: string): { title: string; absolute: boolean } {
  for (const title of candidates) {
    if (`${title}${brandSuffix}`.length <= MAX_TITLE_LENGTH) return { title, absolute: false };
  }
  return { title: candidates[candidates.length - 1]!, absolute: true };
}
