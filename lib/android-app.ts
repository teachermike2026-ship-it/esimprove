/**
 * Android app (Trusted Web Activity) configuration.
 *
 * Everything here is public: package ids and certificate fingerprints are
 * published in /.well-known/assetlinks.json by design. Nothing in this file is
 * a secret, and nothing here may be a guess.
 *
 * PRODUCTION-READY vs PLACEHOLDER
 * - `ANDROID_PACKAGE_NAME` is final once the app is published on Google Play:
 *   a package id can never change after publication.
 * - `PLAY_APP_SIGNING_SHA256_FINGERPRINTS` is intentionally EMPTY. It is a
 *   placeholder the owner fills with the SHA-256 fingerprint(s) of the
 *   **App signing key** shown on Play Console's "Play app signing" page
 *   (https://support.google.com/googleplay/android-developer/answer/9842756;
 *   steps in android/README.md). While it is empty,
 *   /.well-known/assetlinks.json serves `[]`, which is valid JSON and verifies
 *   nothing. A fake fingerprint is never published.
 */

/** Google Play package id (applicationId). Cannot change after publication. */
export const ANDROID_PACKAGE_NAME = "esimprove.app";

/** Version shown in the Account tab: the latest app release (appVersionName in android/twa-manifest.json). */
export const ANDROID_APP_VERSION = "1.1.0";

/**
 * PLACEHOLDER — owner must fill in. SHA-256 fingerprints of the Play App
 * Signing key (and optionally the upload key, for sideloaded test builds),
 * in colon-separated uppercase hex, e.g. "AB:CD:...:EF" (32 bytes).
 */
export const PLAY_APP_SIGNING_SHA256_FINGERPRINTS: readonly string[] = [];

const FINGERPRINT_PATTERN = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/;

/** Normalizes and keeps only well-formed SHA-256 certificate fingerprints. */
export function validFingerprints(values: readonly string[]): string[] {
  const unique = new Set<string>();
  for (const value of values) {
    const normalized = value.trim().toUpperCase();
    if (FINGERPRINT_PATTERN.test(normalized)) unique.add(normalized);
  }
  return [...unique];
}

/**
 * Optional extra fingerprints from ANDROID_SHA256_CERT_FINGERPRINTS
 * (comma-separated), e.g. an upload key used only for internal test builds.
 * Malformed values are dropped, never published.
 */
export function configuredFingerprints(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const fromEnv = (env.ANDROID_SHA256_CERT_FINGERPRINTS ?? "").split(",");
  return validFingerprints([...PLAY_APP_SIGNING_SHA256_FINGERPRINTS, ...fromEnv]);
}

export type AssetLinkStatement = {
  relation: string[];
  target: { namespace: "android_app"; package_name: string; sha256_cert_fingerprints: string[] };
};

/**
 * Digital Asset Links statements for the TWA. Returns an empty list until a
 * real fingerprint is configured, so an unconfigured deployment verifies
 * nothing instead of publishing a placeholder.
 */
export function assetLinksStatements(
  env: Record<string, string | undefined> = process.env,
): AssetLinkStatement[] {
  const fingerprints = configuredFingerprints(env);
  if (fingerprints.length === 0) return [];
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: ANDROID_PACKAGE_NAME,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}

/**
 * How purchases behave inside the Android app. Browsers visiting the website
 * are never affected: every mode only acts in a tab the app opened.
 * - "in_app" (default): the app shows the website's checkout unchanged.
 * - "website_only": the app is consumption-only. Cart, add-to-cart, checkout,
 *   Whop and USDT are hidden inside the app, and opening a cart, checkout or
 *   payment URL there shows a neutral notice instead, with no link or text
 *   about where or how to pay (Play's steering rules).
 * - "whop_only": NOT ENABLED. Prepared for a possible answer from Google: the
 *   app keeps Whop (card, Apple Pay, Google Pay) and hides and blocks USDT.
 * - "play_billing": the app hides the website's cart, checkout, Whop and USDT
 *   exactly like "website_only" (same blocked paths, same app-only CSS), and
 *   plan pages offer a Google Play purchase instead (Digital Goods API +
 *   Payment Request API, verified on the server: lib/play-billing/).
 * Controlled by ANDROID_APP_PURCHASE_MODE; anything else means "in_app".
 * See docs/android/PAYMENTS_OPEN_QUESTION.md before changing it.
 */
export type AndroidPurchaseMode = "in_app" | "website_only" | "whop_only" | "play_billing";

export function androidPurchaseMode(
  env: Record<string, string | undefined> = process.env,
): AndroidPurchaseMode {
  const value = (env.ANDROID_APP_PURCHASE_MODE ?? "").trim().toLowerCase();
  return value === "website_only" || value === "whop_only" || value === "play_billing" ? value : "in_app";
}

/** Query parameter the TWA adds to its start URL (see android/twa-manifest.json). */
export const ANDROID_APP_SOURCE_PARAM = "source";
export const ANDROID_APP_SOURCE_VALUE = "android-app";

/**
 * Request header the proxy sets when the URL carries ?source=android-app, so
 * server-side login redirects (which cannot see the query) keep the flag. Any
 * value a client sends is removed by the proxy first.
 */
export const ANDROID_APP_SOURCE_HEADER = "x-android-app-source";

/** True when `search` (a URL query string) carries ?source=android-app. */
export function hasAndroidAppSource(search: string): boolean {
  return new URLSearchParams(search).get(ANDROID_APP_SOURCE_PARAM) === ANDROID_APP_SOURCE_VALUE;
}

/**
 * Adds ?source=android-app to a same-site redirect target when `keep` is true,
 * so a page the app opens through a redirect still switches app mode on.
 */
export function withAndroidAppSource(target: string, keep: boolean): string {
  if (!keep) return target;
  const url = new URL(target, "http://local.invalid");
  url.searchParams.set(ANDROID_APP_SOURCE_PARAM, ANDROID_APP_SOURCE_VALUE);
  return url.pathname + url.search + url.hash;
}

/** sessionStorage key marking a tab the app opened (per tab, never sent to the server). */
export const ANDROID_APP_STORAGE_KEY = "esimprove_android_app";

/** <html> attribute set in an app tab when ANDROID_APP_PURCHASE_MODE is play_billing. */
export const PLAY_BILLING_ATTRIBUTE = "data-app-billing";

/** Removes a non-default locale prefix (/es, /fr, /ar) from a pathname. */
function stripLocale(pathname: string): string {
  return pathname.replace(/^\/(?:es|fr|ar)(?=\/|$)/, "") || "/";
}

/**
 * True when `pathname`, opened inside the app, must show the neutral notice
 * instead of its content. /checkout/success stays reachable in every mode: it
 * shows an order that already exists.
 */
export function isAppBlockedPath(mode: AndroidPurchaseMode, pathname: string | null): boolean {
  if (!pathname || mode === "in_app") return false;
  const path = stripLocale(pathname).replace(/\/+$/, "") || "/";
  const crypto = path.startsWith("/checkout/crypto/") || path === "/checkout/crypto";
  if (mode === "whop_only") return crypto;
  return (
    path === "/cart" ||
    path === "/checkout" ||
    path === "/checkout/pay" ||
    path.startsWith("/checkout/pay/") ||
    crypto
  );
}

/**
 * What the purchase gate shows:
 * - "content": the page as on the website (not a blocked path, or default mode);
 * - "guarded": a blocked path before the app check has run (server render and
 *   first client render). The content is rendered for browsers, and app-only
 *   CSS hides it inside the app;
 * - "notice": a blocked path inside the app: the neutral notice only.
 */
export type AppGateView = "content" | "guarded" | "notice";

export function appGateView(
  mode: AndroidPurchaseMode,
  pathname: string | null,
  inApp: boolean | null,
): AppGateView {
  if (!isAppBlockedPath(mode, pathname)) return "content";
  if (inApp === true) return "notice";
  return "guarded";
}

/**
 * Inline script placed first in <body> (with the CSP nonce). In a tab the app
 * opened it sets `data-android-app` on <html>, and in a restricted mode also
 * `data-app-purchase="<mode>"`, before anything paints, so app-only CSS hides
 * purchase UI without a flash. In a normal browser it changes nothing: no
 * attribute, no storage, no cookie.
 */
export function androidAppBootScript(mode: AndroidPurchaseMode): string {
  // play_billing hides the website's purchase UI exactly like website_only, so it
  // reuses that attribute value (and every app-only CSS rule scoped to it), and
  // adds data-app-billing="play" for the Google Play purchase button.
  const restricted =
    mode === "in_app"
      ? ""
      : mode === "play_billing"
        ? `d.setAttribute("data-app-purchase","website_only");d.setAttribute(${JSON.stringify(PLAY_BILLING_ATTRIBUTE)},"play");`
        : `d.setAttribute("data-app-purchase",${JSON.stringify(mode)});`;
  return (
    `(function(){try{var d=document.documentElement,s=window.sessionStorage,k=${JSON.stringify(ANDROID_APP_STORAGE_KEY)};` +
    `var q=new URLSearchParams(location.search).get(${JSON.stringify(ANDROID_APP_SOURCE_PARAM)})===${JSON.stringify(ANDROID_APP_SOURCE_VALUE)};` +
    `var r=document.referrer.indexOf(${JSON.stringify(`android-app://${ANDROID_PACKAGE_NAME}`)})===0;` +
    `if(q||r)s.setItem(k,"1");` +
    `if(s.getItem(k)==="1"){d.setAttribute("data-android-app","1");${restricted}}` +
    `}catch(e){}})()`
  );
}

/*
 * Second app signal, independent of the per-tab flag: Google Play checkout.
 * Only the Android app installed from Google Play (with Play Billing, 1.1.0+)
 * gets a working Digital Goods service; a normal browser tab has none. If the
 * flag was lost (new tab, Android restart, a redirect that dropped it), this
 * check sets app mode again. No cookie and nothing sent to the server.
 */

/** Payment method id of Google Play checkout (Digital Goods API / Payment Request). */
export const GOOGLE_PLAY_CHECKOUT_METHOD = "https://play.google.com/billing";

/** <html> attribute present while the Google Play checkout check runs. */
export const APP_CHECK_ATTRIBUTE = "data-app-check";

/** <html> attribute set when Google Play checkout answered as available. */
export const APP_PLAY_CHECKOUT_ATTRIBUTE = "data-app-play-checkout";

/** Window event fired when the check has answered (either way). */
export const APP_CHECK_EVENT = "esimprove:app-check";

/** Longest wait for an answer; after it the page behaves as the website. */
export const APP_CHECK_TIMEOUT_MS = 5000;

/** Checkout form fields that tell the server the request came from the app. */
export const APP_CONTEXT_FIELDS = {
  /** "1" when Google Play checkout answered as available in this tab. */
  playCheckout: "appPlayCheckout",
  /** "1" when the tab carries the app flag. */
  appSession: "appSession",
} as const;

function appModeAttributes(mode: AndroidPurchaseMode): string {
  if (mode === "in_app") return "";
  return mode === "play_billing"
    ? `d.setAttribute("data-app-purchase","website_only");d.setAttribute(${JSON.stringify(PLAY_BILLING_ATTRIBUTE)},"play");`
    : `d.setAttribute("data-app-purchase",${JSON.stringify(mode)});`;
}

/**
 * Inline script placed right after androidAppBootScript (same nonce). In a
 * browser without the Digital Goods API (every desktop browser, Safari,
 * Firefox, ...) it returns at once and changes nothing. Where the API exists it
 * asks for Google Play checkout:
 * - until it answers, a tab not yet known as the app gets
 *   data-app-check="pending", and app/android-app-check.css hides the cart,
 *   checkout, card and crypto UI;
 * - available: the tab is marked as the app (same flag and attributes as the
 *   boot script) plus data-app-play-checkout="1";
 * - not available, an error, or no answer within APP_CHECK_TIMEOUT_MS: the
 *   attribute is removed and the page is the normal website.
 */
export function playCheckoutCheckScript(mode: AndroidPurchaseMode): string {
  if (mode === "in_app") return "";
  return (
    `(function(){var d=document.documentElement;try{var w=window,s=w.sessionStorage,k=${JSON.stringify(ANDROID_APP_STORAGE_KEY)};` +
    `if(typeof w.getDigitalGoodsService!=="function")return;` +
    `if(s.getItem(k)!=="1")d.setAttribute(${JSON.stringify(APP_CHECK_ATTRIBUTE)},"pending");` +
    `var done=false;var finish=function(ok){if(done)return;done=true;` +
    `if(ok){try{s.setItem(k,"1")}catch(e){}d.setAttribute("data-android-app","1");${appModeAttributes(mode)}d.setAttribute(${JSON.stringify(APP_PLAY_CHECKOUT_ATTRIBUTE)},"1");}` +
    `d.removeAttribute(${JSON.stringify(APP_CHECK_ATTRIBUTE)});try{w.dispatchEvent(new Event(${JSON.stringify(APP_CHECK_EVENT)}))}catch(e){}};` +
    `setTimeout(function(){finish(false)},${APP_CHECK_TIMEOUT_MS});` +
    `Promise.resolve(w.getDigitalGoodsService(${JSON.stringify(GOOGLE_PLAY_CHECKOUT_METHOD)})).then(function(x){finish(!!x)},function(){finish(false)});` +
    `}catch(e){d.removeAttribute(${JSON.stringify(APP_CHECK_ATTRIBUTE)})}})()`
  );
}

/**
 * Website payment methods the app never offers in `mode`: none in "in_app",
 * crypto in "whop_only", card (Whop) and crypto in "website_only" and
 * "play_billing".
 */
export function appBlocksPaymentMethod(mode: AndroidPurchaseMode, method: string): boolean {
  if (mode === "in_app") return false;
  if (mode === "whop_only") return method === "crypto";
  return method === "card" || method === "crypto";
}

/**
 * Server-side refusal (defence in depth): true when a checkout request says it
 * came from the app (Google Play checkout available, or the app flag) and
 * `method` is one the app never offers. A normal browser sends neither signal,
 * so the website checkout is unaffected.
 */
export function appPaymentRefused(
  mode: AndroidPurchaseMode,
  method: string,
  signals: { playCheckout: boolean; appSession: boolean },
): boolean {
  return (signals.playCheckout || signals.appSession) && appBlocksPaymentMethod(mode, method);
}

/** Session storage key: the page that was reloaded once for Google Play checkout in this tab. */
export const PLAY_CHECKOUT_RELOAD_KEY = "esimprove_play_reload";

/**
 * Inside the app, plan pages are usually opened by a client-side navigation,
 * which keeps the Permissions-Policy of the page the visitor started on
 * (`payment=()`), so Chrome refuses Google Play checkout with NotAllowedError.
 * Returns true (and remembers the page) when the plan page should be reloaded
 * once as a full document, which gets the plan page's `payment=(self)`. Never
 * twice for the same page in a row, so it cannot loop; any other error, or
 * storage that cannot be used, returns false.
 */
export function shouldReloadForPlayCheckout(
  error: unknown,
  storage: Pick<Storage, "getItem" | "setItem">,
  path: string,
): boolean {
  if (typeof error !== "object" || error === null || (error as { name?: unknown }).name !== "NotAllowedError") return false;
  try {
    if (storage.getItem(PLAY_CHECKOUT_RELOAD_KEY) === path) return false;
    storage.setItem(PLAY_CHECKOUT_RELOAD_KEY, path);
    return true;
  } catch {
    return false;
  }
}
