import { touristRank } from "@/lib/play-billing/app-destinations";

/** The countries shown on the home page, in this order. */
export const HOME_COUNTRIES = ["TR", "FR", "US", "AE", "JP"] as const;

/**
 * The five home page countries. One that has no plans today is replaced by the
 * next most visited country, so there is never an empty card.
 */
export function homeCountries<T extends { countryCode: string; planCount: number }>(destinations: T[]): T[] {
  const code = (item: T) => item.countryCode.trim().toUpperCase();
  const sellable = destinations.filter((item) => item.planCount > 0);
  const chosen = HOME_COUNTRIES.flatMap((wanted) => sellable.find((item) => code(item) === wanted) ?? []);
  const others = sellable
    .filter((item) => !chosen.includes(item))
    .sort((a, b) => touristRank(code(a)) - touristRank(code(b)));
  return [...chosen, ...others].slice(0, HOME_COUNTRIES.length);
}

/** One real plan to show: about 1 GB for 7 days when there is one, else the cheapest. */
export function samplePlan<T extends { dataMb: number; validityDays: number; priceMinor: number }>(plans: T[]): T | null {
  const byPrice = [...plans].sort((a, b) => a.priceMinor - b.priceMinor);
  const oneGb = (plan: T) => plan.dataMb >= 1000 && plan.dataMb <= 1024;
  return byPrice.find((plan) => oneGb(plan) && plan.validityDays === 7) ?? byPrice.find(oneGb) ?? byPrice[0] ?? null;
}
