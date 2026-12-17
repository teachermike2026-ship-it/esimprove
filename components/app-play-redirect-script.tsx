import { ANDROID_APP_SOURCE_PARAM, ANDROID_APP_SOURCE_VALUE, PLAY_BILLING_ATTRIBUTE } from "@/lib/android-app";

/**
 * Inline script (with the CSP nonce) for a page the Android app does not show:
 * inside the app with Google Play billing, it leaves for `target` while the
 * page is still loading, before anything paints. androidAppBootScript runs
 * first in <body>, so the app attribute is already set. In a normal browser
 * it does nothing. AppUnlistedRedirect (components/app-play-list.tsx) covers
 * client-side navigation and a late app check.
 */
export function appUnlistedRedirectScript(target: string): string {
  const url = new URL(target, "http://local.invalid");
  url.searchParams.set(ANDROID_APP_SOURCE_PARAM, ANDROID_APP_SOURCE_VALUE);
  const destination = url.pathname + url.search;
  return (
    `(function(){try{if(document.documentElement.getAttribute(${JSON.stringify(PLAY_BILLING_ATTRIBUTE)})==="play")` +
    `location.replace(${JSON.stringify(destination)})}catch(e){}})()`
  );
}

export function AppUnlistedRedirectScript({ target, nonce }: { target: string; nonce?: string }) {
  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: appUnlistedRedirectScript(target) }} />;
}
