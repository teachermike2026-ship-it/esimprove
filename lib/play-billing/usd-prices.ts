/**
 * The US dollar price each Google Play product was created with. Server only:
 * the plan list carries the prices of the plans it lists, so the Store shows
 * them at once and in dollars. Google's payment screen shows the final price
 * in the buyer's own currency. These are not the website's prices.
 */
import type { AppShopDestination } from "@/lib/app-shop-types";
import prices from "@/lib/play-billing/play-usd-prices.json";

const USD_CENTS = prices.usdCents as Readonly<Record<string, number>>;

export function playUsdCents(productId: string): number | undefined {
  return USD_CENTS[productId];
}

export function withPlayUsd(destinations: AppShopDestination[]): AppShopDestination[] {
  return destinations.map((destination) => ({
    ...destination,
    plans: destination.plans.map((plan) => {
      const playUsd = plan.productId ? playUsdCents(plan.productId) : undefined;
      return playUsd === undefined ? plan : { ...plan, playUsd };
    }),
  }));
}
