/**
 * Android app only: the address of the Store tab. With the app's own start
 * parameter the server sends the Store alone, without the website home page
 * the app never shows (about 85% of that page), and skips its database reads.
 */
import { ANDROID_APP_SOURCE_PARAM, ANDROID_APP_SOURCE_VALUE } from "@/lib/android-app";

/** The same home page address, asking for the app's Store. Keeps language, query and section. */
export function appStoreUrl(url: string): string {
  const [rest, hash] = splitOnce(url, "#");
  const [path, query] = splitOnce(rest, "?");
  const params = new URLSearchParams(query);
  params.set(ANDROID_APP_SOURCE_PARAM, ANDROID_APP_SOURCE_VALUE);
  return `${path}?${params.toString()}${hash ? `#${hash}` : ""}`;
}

function splitOnce(text: string, mark: string): [string, string] {
  const at = text.indexOf(mark);
  return at < 0 ? [text, ""] : [text.slice(0, at), text.slice(at + 1)];
}

/** True when a home page request asks for the app's Store only. */
export function isAppStoreRequest(source: string | string[] | undefined): boolean {
  return source === ANDROID_APP_SOURCE_VALUE;
}

interface PolicyDocument {
  permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
  featurePolicy?: { allowsFeature?: (feature: string) => boolean };
}

/**
 * True when the page that is open may already ask Google Play for prices
 * (Permissions-Policy `payment=(self)`: the app's start page and plan pages).
 * The Store can then open in place. Otherwise, or if the browser cannot tell,
 * it needs a full page load (components/app-home-full-load.tsx).
 */
export function pageAllowsPlayPrices(doc: unknown = typeof document === "undefined" ? null : document): boolean {
  const policy = (doc as PolicyDocument | null)?.permissionsPolicy ?? (doc as PolicyDocument | null)?.featurePolicy;
  try {
    return policy?.allowsFeature?.("payment") === true;
  } catch {
    return false;
  }
}
