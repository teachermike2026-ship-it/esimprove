"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

function isAppPurchaseTab(): boolean {
  return document.documentElement.getAttribute("data-app-purchase") === "website_only";
}

/**
 * For attributes (placeholder, aria-label) that AppText's CSS swap cannot reach:
 * returns `app` in a tab the Android app opened, `web` everywhere else. The
 * server render and the first client render use `web`, so the website markup
 * is unchanged and hydration matches.
 */
export function useAppAttributeText(web: string, app: string): string {
  const inApp = useSyncExternalStore(noSubscription, isAppPurchaseTab, () => false);
  return inApp ? app : web;
}
