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
export const ANDROID_PACKAGE_NAME = "com.esimprove.app";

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
 * How purchases behave inside the Android app.
 * - "in_app" (default): the app shows the website's checkout unchanged.
 * - "website_only": the app is consumption-only. Checkout pages opened inside
 *   the app show a neutral notice instead of the payment form, with no link to
 *   an external payment page (Play's steering rules). Purchases on the
 *   website itself are unaffected.
 * Controlled by ANDROID_APP_PURCHASE_MODE; anything else means "in_app".
 * See docs/android/PAYMENTS_OPEN_QUESTION.md before changing it.
 */
export type AndroidPurchaseMode = "in_app" | "website_only";

export function androidPurchaseMode(
  env: Record<string, string | undefined> = process.env,
): AndroidPurchaseMode {
  return (env.ANDROID_APP_PURCHASE_MODE ?? "").trim().toLowerCase() === "website_only"
    ? "website_only"
    : "in_app";
}

/** Query parameter the TWA adds to its start URL (see android/twa-manifest.json). */
export const ANDROID_APP_SOURCE_PARAM = "source";
export const ANDROID_APP_SOURCE_VALUE = "android-app";
