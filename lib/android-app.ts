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
