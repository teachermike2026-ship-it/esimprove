/**
 * Android app only: the Store's plan list, shared by the Store and My eSIMs.
 * Kept in memory while the app is open and in localStorage for the next time it
 * is opened, so the Store shows the list at once instead of a loading screen.
 * The list is public (the same for everyone), carries no Google Play price and
 * is always asked for again in the background; nothing personal is stored.
 */
import type { AppShopDestination } from "@/lib/app-shop-types";
import type { Locale } from "@/lib/i18n/config";

export const APP_SHOP_STORE_KEY = "esimprove:app-shop-v2";
/** A stored list older than this is not shown, not even for a moment. */
export const APP_SHOP_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** The request the start page already sent (appShopEarlyLoadScript), used once. */
interface EarlyLoad {
  locale: string;
  response: Promise<Response>;
}
type EarlyWindow = Window & { __esimproveShop?: EarlyLoad };

const shopUrl = (locale: Locale) => `/api/app-shop?lang=${locale}`;

/**
 * Inline script for the app's start page: asks for the plan list while the
 * page's own scripts are still downloading, so the two no longer wait for each
 * other. Only on a phone without a stored list; loadShop() takes the answer.
 */
export function appShopEarlyLoadScript(locale: Locale): string {
  return (
    `(function(){try{var v=JSON.parse(localStorage.getItem(${JSON.stringify(APP_SHOP_STORE_KEY)})||"null");` +
    `if(v&&v.locale===${JSON.stringify(locale)}&&Date.now()-v.at<${APP_SHOP_MAX_AGE_MS})return}catch(e){}` +
    `try{var r=fetch(${JSON.stringify(shopUrl(locale))},{credentials:"omit"});r.catch(function(){});` +
    `window.__esimproveShop={locale:${JSON.stringify(locale)},response:r}}catch(e){}})()`
  );
}

/** The start page's answer when there is a good one, otherwise a new request. */
async function askServer(locale: Locale): Promise<Response> {
  const holder = window as EarlyWindow;
  const early = holder.__esimproveShop;
  delete holder.__esimproveShop;
  if (early?.locale === locale) {
    try {
      const response = await early.response;
      if (response.ok) return response;
    } catch {
      // The early request failed: ask again below.
    }
  }
  return fetch(shopUrl(locale), { credentials: "omit" });
}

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

/** The list kept from an earlier page or an earlier visit. Browser only, after mount. */
export function storedShop(locale: Locale, now = Date.now()): AppShopDestination[] | null {
  if (usable(kept, locale, now)) return kept.destinations;
  try {
    const value = JSON.parse(window.localStorage.getItem(APP_SHOP_STORE_KEY) ?? "null") as Kept | null;
    if (!usable(value, locale, now)) return null;
    kept = value;
    return value.destinations;
  } catch {
    return null;
  }
}

/** Asks the server for the list. Throws when it is unavailable. */
export async function loadShop(locale: Locale): Promise<AppShopDestination[]> {
  const response = await askServer(locale);
  if (!response.ok) throw new Error("unavailable");
  const { destinations } = (await response.json()) as { destinations: AppShopDestination[] };
  // The same list as before keeps its identity, so nothing on the screen is drawn again.
  if (kept && kept.locale === locale && JSON.stringify(kept.destinations) === JSON.stringify(destinations)) {
    kept.at = Date.now();
  } else {
    kept = { locale, at: Date.now(), destinations };
  }
  try {
    window.localStorage.setItem(APP_SHOP_STORE_KEY, JSON.stringify(kept));
  } catch {
    // Storage full or blocked: memory still serves this page.
  }
  return kept.destinations;
}
