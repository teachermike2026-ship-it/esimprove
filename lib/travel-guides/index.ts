/**
 * Travel guides of 17 December 2026 with dated prices in the text.
 *
 * Kept apart from lib/editorial, whose articles never type a price. When plan
 * prices change, update the figures here and the dates in `updatedAt` and `note`.
 */
import { EDITORIAL_AUTHOR, editorialCategoryName, plainInline } from "@/lib/editorial";
import type { BlogCard } from "@/lib/blog-public";
import type { TravelGuide, TravelGuideBlock } from "./types";
import { baliIndonesiaEsimGuide } from "./articles/bali-indonesia-esim-guide";
import { chinaEsimGoogleWhatsapp } from "./articles/china-esim-google-whatsapp";
import { dubaiUaeEsimGuide } from "./articles/dubai-uae-esim-guide";
import { egyptEsimTravelGuide } from "./articles/egypt-esim-travel-guide";
import { esimForUmrahSaudiArabia } from "./articles/esim-for-umrah-saudi-arabia";
import { esimVsRoamingVsLocalSim } from "./articles/esim-vs-roaming-vs-local-sim";
import { moroccoEsimTravelGuide } from "./articles/morocco-esim-travel-guide";
import { turkeyEsimIstanbulGuide } from "./articles/turkey-esim-istanbul-guide";
import { usaEsimForTourists } from "./articles/usa-esim-for-tourists";
import { useEsimAndPhysicalSimDualSim as dualSimGuide } from "./articles/use-esim-and-physical-sim-dual-sim";

export type { TravelGuide, TravelGuideBlock } from "./types";

export const TRAVEL_GUIDES: TravelGuide[] = [
  esimForUmrahSaudiArabia,
  dubaiUaeEsimGuide,
  moroccoEsimTravelGuide,
  turkeyEsimIstanbulGuide,
  chinaEsimGoogleWhatsapp,
  usaEsimForTourists,
  egyptEsimTravelGuide,
  baliIndonesiaEsimGuide,
  esimVsRoamingVsLocalSim,
  dualSimGuide,
];

const WORDS_PER_MINUTE = 230;

export function getTravelGuide(slug: string): TravelGuide | undefined {
  return TRAVEL_GUIDES.find((guide) => guide.slug === slug);
}

export function isTravelGuideSlug(slug: string): boolean {
  return getTravelGuide(slug) !== undefined;
}

export function travelGuideForDestination(slug: string): TravelGuide | undefined {
  return TRAVEL_GUIDES.find((guide) => guide.destination === slug);
}

export function hasPrice(text: string): boolean {
  return /\$\d/.test(text);
}

function blockText(block: TravelGuideBlock): string[] {
  if (typeof block === "string") return [block];
  if ("direct" in block) return [block.direct];
  if ("h2" in block) return [block.h2];
  if ("ul" in block) return block.ul;
  if ("ol" in block) return block.ol;
  if ("table" in block) return [...block.table.head, ...block.table.rows.flat()];
  return [];
}

/** Every inline string of a guide, with its link markup. */
export function travelGuideTexts(guide: TravelGuide): string[] {
  return [
    guide.quickAnswer,
    ...guide.keyFacts.flat(),
    ...guide.body.flatMap(blockText),
    ...guide.faq.flatMap((item) => [item.q, item.a]),
  ];
}

export function travelGuideWordCount(guide: TravelGuide): number {
  return travelGuideTexts(guide).map(plainInline).join(" ").split(/\s+/).filter(Boolean).length;
}

export function travelGuideMinutes(guide: TravelGuide): number {
  return Math.max(1, Math.round(travelGuideWordCount(guide) / WORDS_PER_MINUTE));
}

export function travelGuideCard(guide: TravelGuide): BlogCard {
  return {
    key: `g:${guide.slug}`,
    source: "editorial",
    slug: guide.slug,
    title: guide.title,
    excerpt: guide.excerpt,
    categorySlug: guide.category,
    categoryName: editorialCategoryName(guide.category),
    publishedAt: new Date(`${guide.publishedAt}T00:00:00Z`),
    updatedAt: new Date(`${guide.updatedAt}T00:00:00Z`),
    readingMinutes: travelGuideMinutes(guide),
    authorName: EDITORIAL_AUTHOR,
    art: guide.art,
    image: null,
    featured: false,
    popular: false,
  };
}

function matchesSearch(guide: TravelGuide, query: string): boolean {
  const normalise = (value: string) => value.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  const haystack = normalise([guide.title, guide.excerpt, ...guide.keywords, editorialCategoryName(guide.category)].join(" "));
  return normalise(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export function travelGuideCards(options: { categorySlug?: string; query?: string } = {}): BlogCard[] {
  const query = options.query?.trim().slice(0, 100) ?? "";
  return TRAVEL_GUIDES.filter(
    (guide) => (!options.categorySlug || guide.category === options.categorySlug) && (!query || matchesSearch(guide, query)),
  ).map(travelGuideCard);
}
