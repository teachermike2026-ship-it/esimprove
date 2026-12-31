import type { Metadata } from "next";
import { editorialForDestination } from "@/lib/editorial";
import { travelGuideForDestination } from "@/lib/travel-guides";

/**
 * Bing stopped serving the whole site on 27 Dec 2026 ("Indexed but cannot be
 * served") without giving a reason. Its Webmaster Guidelines name near-duplicate
 * pages and pages generated at scale, and about 84% of the wording on a typical
 * country page is shared with the others (228 pages in 4 languages). So Bing
 * is asked to index only the country pages with something of their own: a
 * written guide, or a large choice of plans.
 *
 * Only the "bingbot" robots tag changes. Google and every other search engine
 * keep the normal "index, follow", and visitors see the same page.
 */
export const BING_MIN_PLANS = 17;

export function bingShouldIndexDestination(slug: string, planCount: number): boolean {
  return planCount >= BING_MIN_PLANS || Boolean(editorialForDestination(slug) ?? travelGuideForDestination(slug));
}

export function bingDestinationMeta(slug: string, planCount: number): Pick<Metadata, "other"> {
  return bingShouldIndexDestination(slug, planCount) ? {} : { other: { bingbot: "noindex, follow" } };
}
