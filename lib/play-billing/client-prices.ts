/**
 * Google Play prices in the Android app, from the Digital Goods API
 * (getDetails with lists of product IDs, in batches). Cached for the visit:
 * in memory and in sessionStorage, so going back to the home page or opening
 * another tab of the same visit does not ask Google again. Browser only.
 */
import { PLAY_BILLING_ATTRIBUTE } from "@/lib/android-app";

export const PLAY_BILLING_METHOD = "https://play.google.com/billing";
export const PLAY_PRICE_BATCH_SIZE = 20;
export const PLAY_PRICE_CACHE_KEY = "esimprove_play_prices_v1";

export interface PlayPrice {
  currency: string;
  value: string;
}
interface ItemDetails {
  itemId: string;
  price: PlayPrice;
}
interface DigitalGoodsService {
  getDetails(itemIds: string[]): Promise<ItemDetails[]>;
}
type DigitalGoodsWindow = Window & {
  getDigitalGoodsService?: (serviceProvider: string) => Promise<DigitalGoodsService>;
};

/** Formats Google's price in the visitor's language. Falls back to "value currency". */
export function formatPlayPrice(price: { currency: string; value: string }, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: price.currency }).format(Number(price.value));
  } catch {
    return `${price.value} ${price.currency}`;
  }
}

const memory = new Map<string, PlayPrice>();

function readStore(): Record<string, PlayPrice> {
  try {
    return JSON.parse(window.sessionStorage.getItem(PLAY_PRICE_CACHE_KEY) ?? "{}") as Record<string, PlayPrice>;
  } catch {
    return {};
  }
}

function writeStore(prices: Map<string, PlayPrice>) {
  try {
    window.sessionStorage.setItem(PLAY_PRICE_CACHE_KEY, JSON.stringify(Object.fromEntries(prices)));
  } catch {
    // Storage full or blocked: the in-memory cache still serves this page.
  }
}

/** The currency of the Google Play prices already received in this visit, or null. */
export function knownPlayCurrency(): string | null {
  for (const price of memory.values()) return price.currency;
  for (const price of Object.values(readStore())) if (price?.currency) return price.currency;
  return null;
}

/** True when this tab buys through Google Play and the browser offers the Digital Goods API. */
export function playPricesAvailable(): boolean {
  try {
    return (
      document.documentElement.getAttribute(PLAY_BILLING_ATTRIBUTE) === "play" &&
      typeof (window as DigitalGoodsWindow).getDigitalGoodsService === "function"
    );
  } catch {
    return false;
  }
}

/**
 * Prices for these product IDs. Cached ones are not asked again; the rest go
 * to getDetails in batches of PLAY_PRICE_BATCH_SIZE. Products Google does not
 * return are simply missing. Throws when the Digital Goods API is refused.
 */
export async function fetchPlayPrices(productIds: readonly string[]): Promise<Map<string, PlayPrice>> {
  if (memory.size === 0) for (const [id, price] of Object.entries(readStore())) memory.set(id, price);
  const missing = [...new Set(productIds)].filter((id) => !memory.has(id));
  if (missing.length > 0) {
    const service = await (window as DigitalGoodsWindow).getDigitalGoodsService!(PLAY_BILLING_METHOD);
    for (let start = 0; start < missing.length; start += PLAY_PRICE_BATCH_SIZE) {
      const details = await service.getDetails(missing.slice(start, start + PLAY_PRICE_BATCH_SIZE));
      for (const item of details) {
        if (item?.itemId && item.price?.currency && item.price.value) memory.set(item.itemId, item.price);
      }
    }
    writeStore(memory);
  }
  const result = new Map<string, PlayPrice>();
  for (const id of productIds) {
    const price = memory.get(id);
    if (price) result.set(id, price);
  }
  return result;
}

/** The cheapest of these prices (in the currency Google returned for the first one), or null. */
export function cheapestPlayPrice(prices: Iterable<PlayPrice>): PlayPrice | null {
  let best: PlayPrice | null = null;
  for (const price of prices) {
    const value = Number(price.value);
    if (!Number.isFinite(value)) continue;
    if (best && price.currency !== best.currency) continue;
    if (!best || value < Number(best.value)) best = price;
  }
  return best;
}
