/**
 * Android app only: the Store's plan list, shared by the Store and My eSIMs.
 * Kept in memory while the app is open and in sessionStorage for a full page
 * load, so going back to the Store shows the list at once instead of a loading
 * screen. The list is public (the same for everyone) and always asked for
 * again in the background; nothing personal is stored.
 */
import type { AppShopDestination } from "@/lib/app-shop-types";
import type { Locale } from "@/lib/i18n/config";

export const APP_SHOP_STORE_KEY = "esimprove:app-shop-v1";
/** A stored list older than this is not shown, not even for a moment. */
export const APP_SHOP_MAX_AGE_MS = 30 * 60 * 1000;

interface Kept {
  locale: Locale;
  at: number;
  destinations: AppShopDestination[];
}

let kept: Kept | null = null;

function usable(value: Kept | null, locale: Locale, now: number): value is Kept {
  return (
    value !== null &&
    value.locale === locale &&
    Array.isArray(value.destinations) &&
    value.destinations.length > 0 &&
    now - value.at >= 0 &&
    now - value.at < APP_SHOP_MAX_AGE_MS
  );
}

/** The list kept in memory; safe while rendering (never set on the server or before the first load). */
export function rememberedShop(locale: Locale): AppShopDestination[] | null {
  return kept && kept.locale === locale ? kept.destinations : null;
}

/** The list kept from an earlier page of this visit. Browser only, after mount. */
export function storedShop(locale: Locale, now = Date.now()): AppShopDestination[] | null {
  if (usable(kept, locale, now)) return kept.destinations;
  try {
    const value = JSON.parse(window.sessionStorage.getItem(APP_SHOP_STORE_KEY) ?? "null") as Kept | null;
    if (!usable(value, locale, now)) return null;
    kept = value;
    return value.destinations;
  } catch {
    return null;
  }
}

/** Asks the server for the list. Throws when it is unavailable. */
export async function loadShop(locale: Locale): Promise<AppShopDestination[]> {
  const response = await fetch(`/api/app-shop?lang=${locale}`, { credentials: "omit" });
  if (!response.ok) throw new Error("unavailable");
  const { destinations } = (await response.json()) as { destinations: AppShopDestination[] };
  // The same list as before keeps its identity, so nothing on the screen is drawn again.
  if (kept && kept.locale === locale && JSON.stringify(kept.destinations) === JSON.stringify(destinations)) {
    kept.at = Date.now();
  } else {
    kept = { locale, at: Date.now(), destinations };
  }
  try {
    window.sessionStorage.setItem(APP_SHOP_STORE_KEY, JSON.stringify(kept));
  } catch {
    // Storage full or blocked: memory still serves this page.
  }
  return kept.destinations;
}
