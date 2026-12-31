/**
 * Shapes of the Shop screen's data (Android app). Kept apart from
 * lib/app-shop.ts, which builds it on the server, so the browser never
 * downloads the Google Play product list.
 */
import type { AppPlanKind } from "@/lib/app-plan-line";

export const APP_SHOP_SCOPES = ["countries", "regions", "global"] as const;
export type AppShopScope = (typeof APP_SHOP_SCOPES)[number];

/** When the days start counting, from the supplier's activation type; null when it is not stated. */
export type AppShopStart = "connect" | "install" | null;

export interface AppShopPlan {
  id: string;
  slug: string;
  /** "5 GB"; empty for unlimited plans. */
  data: string;
  kind: AppPlanKind;
  days: number;
  start: AppShopStart;
  popular: boolean;
  /** Why it is suggested ("Short trip"), in the visitor's language. */
  label?: string;
  /** What makes it different from a plan with the same data and days ("Premium"). */
  tags?: string[];
  /** Google Play product, in play_billing mode only. */
  productId?: string;
  /** Its Google Play price in US cents (lib/play-billing/usd-prices.ts). */
  playUsd?: number;
  /** Website price, only in modes where the app sells through the website's checkout. */
  priceMinor?: number;
  currency?: string;
}

export interface AppShopDestination {
  slug: string;
  name: string;
  scope: AppShopScope;
  /** Flags to show: the country itself, or two covered countries of a region. */
  flags: string[];
  /** Normalized names for the search box (lib/destination-search.ts). */
  names: string[];
  /** Plans on the country page; a card lists at most APP_SHOP_MAX_PLANS of them. */
  planCount: number;
  /** Local operators: the first names, and how many more there are. */
  networks: string[];
  moreNetworks: number;
  /** "4G/5G", "5G"...; empty when the supplier does not state it. */
  speed: string;
  /** True only when the supplier states that every plan allows hotspot. */
  hotspot: boolean;
  plans: AppShopPlan[];
}
