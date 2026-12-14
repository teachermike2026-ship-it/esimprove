"use client";

import { useEffect } from "react";
import { withAndroidAppSource } from "@/lib/android-app";

/** Links marked with this attribute keep the Android app mode when followed. */
export const KEEP_APP_MODE_ATTRIBUTE = "data-keep-app-mode";

/** The href to follow: with ?source=android-app inside the app, unchanged on the website. */
export function keepAppModeHref(href: string, inApp: boolean): string {
  return withAndroidAppSource(href, inApp);
}

/**
 * Inside the Android app, adds ?source=android-app to the language links
 * (LanguageSwitcher) at the moment they are followed, so the new page opens in
 * app mode even if the per-tab flag was lost. Renders nothing; on the website
 * the links are left exactly as they are.
 */
export function KeepAppModeLinks() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (document.documentElement.getAttribute("data-android-app") !== "1") return;
      const link = (event.target as Element | null)?.closest?.(`a[${KEEP_APP_MODE_ATTRIBUTE}]`);
      if (!(link instanceof HTMLAnchorElement)) return;
      const raw = link.getAttribute("href");
      if (!raw) return;
      link.setAttribute("href", keepAppModeHref(raw, true));
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
