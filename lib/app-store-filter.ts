/** Android app, Store: the "Any data", "Any duration" and "5G available" filters. Pure functions. */
import type { AppShopDestination, AppShopPlan } from "@/lib/app-shop-types";

/** "At least this much": GB and days. 0 is "any". */
export const DATA_STEPS = [5, 10, 20] as const;
export const DAY_STEPS = [7, 15, 30] as const;

export interface StoreFilter {
  gigabytes: number;
  days: number;
  fiveG: boolean;
}
export const NO_FILTER: StoreFilter = { gigabytes: 0, days: 0, fiveG: false };

export function isFiltered(filter: StoreFilter): boolean {
  return filter.gigabytes > 0 || filter.days > 0 || filter.fiveG;
}

/** All the data of a plan in GB: "1 GB" a day for 7 days is 7. */
export function planGigabytes(plan: Pick<AppShopPlan, "kind" | "data" | "days">): number {
  if (plan.kind === "unlimited") return Infinity;
  const [amount, unit] = plan.data.split(" ");
  const gigabytes = Number(amount) * (unit === "MB" ? 0.001 : 1);
  return plan.kind === "daily" ? gigabytes * plan.days : gigabytes;
}

/** Destinations with a plan that fits, each with only its fitting plans. The same list when nothing is asked. */
export function filterShop(destinations: AppShopDestination[], filter: StoreFilter): AppShopDestination[] {
  if (!isFiltered(filter)) return destinations;
  return destinations.flatMap((destination) => {
    if (filter.fiveG && !destination.speed.includes("5G")) return [];
    const plans = destination.plans.filter((plan) => planGigabytes(plan) >= filter.gigabytes && plan.days >= filter.days);
    if (plans.length === 0) return [];
    return [plans.length === destination.plans.length ? destination : { ...destination, plans, planCount: plans.length }];
  });
}
