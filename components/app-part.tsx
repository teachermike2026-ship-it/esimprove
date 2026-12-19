"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { APP_CHECK_EVENT } from "@/lib/android-app";

/*
 * Pages that search engines and AI tools read carry website facts only.
 *
 * AppText and PlayCount normally put both texts in the HTML and let CSS pick
 * one. A tool that reads the plain text then sees two sets of facts ("19 plans
 * 4 plans"). Inside <WebsiteFactsOnly>, the app text is left out of the
 * server's HTML for everyone (no user-agent check) and added by the browser
 * only in a tab the Android app opened. The website text is still hidden in
 * the app before the first paint, so the app never shows a website fact.
 */
const WebsiteFactsOnlyContext = createContext(false);

export function WebsiteFactsOnly({ children }: { children: ReactNode }) {
  return <WebsiteFactsOnlyContext.Provider value={true}>{children}</WebsiteFactsOnlyContext.Provider>;
}

function subscribe(onChange: () => void) {
  // The app can also be recognised a moment later (Google Play checkout check).
  window.addEventListener(APP_CHECK_EVENT, onChange);
  return () => window.removeEventListener(APP_CHECK_EVENT, onChange);
}

const isAppTab = () => document.documentElement.getAttribute("data-app-purchase") === "website_only";

/** Content for the Android app only. Outside <WebsiteFactsOnly> it is always in the HTML (hidden by its wrapper). */
export function AppPart({ children }: { children: ReactNode }) {
  const websiteOnly = useContext(WebsiteFactsOnlyContext);
  const inApp = useSyncExternalStore(subscribe, isAppTab, () => false);
  return websiteOnly && !inApp ? null : <>{children}</>;
}
