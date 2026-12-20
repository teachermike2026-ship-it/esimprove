"use client";

import { useEffect } from "react";
import { isAndroidAppSession } from "@/components/android-app-context";
import { appStoreUrl, pageAllowsPlayPrices } from "@/lib/app-store-link";

/** The home page in the four languages. */
export const APP_HOME_PATHS = ["/", "/fr", "/es", "/ar"] as const;

export function isAppHomePath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return (APP_HOME_PATHS as readonly string[]).includes(path);
}

/** What the click handler needs to know about a click on a link. */
export interface HomeLinkClick {
  href: string | null;
  target: string | null;
  download: boolean;
  button: number;
  modified: boolean;
  defaultPrevented: boolean;
}

/**
 * The URL to open with a full page load, or null to leave the click alone.
 *
 * Only in the Android app, only for a plain left click on a same-site link to
 * the home page. A client-side navigation would keep the current document and
 * so the Permissions-Policy of the page the user came from (`payment=()`),
 * under which Chrome refuses the Google Play prices of "Popular destinations".
 * A full load fetches the home document, which allows `payment=(self)`.
 */
export function homeFullLoadUrl(click: HomeLinkClick, current: string, inApp: boolean): string | null {
  if (!inApp || !click.href) return null;
  if (click.defaultPrevented || click.button !== 0 || click.modified || click.download) return null;
  if (click.target && click.target !== "_self") return null;
  let url: URL;
  let here: URL;
  try {
    here = new URL(current);
    url = new URL(click.href, here);
  } catch {
    return null;
  }
  if (url.origin !== here.origin || !isAppHomePath(url.pathname)) return null;
  // A link to a section of the page already shown scrolls in place.
  if (url.hash && url.pathname === here.pathname && url.search === here.search) return null;
  return url.href;
}

interface ClickLike {
  target: EventTarget | null;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

interface WindowLike {
  location: { href: string; assign(url: string): void };
  addEventListener(type: "click", listener: (event: ClickLike) => void, capture: boolean): void;
  removeEventListener(type: "click", listener: (event: ClickLike) => void, capture: boolean): void;
}

/**
 * Listens for clicks on the window in the capture phase, before React and the
 * Next.js <Link> handler, so every link back to the home page is covered:
 * logo, footer, "Home", breadcrumbs, error pages. Returns the clean-up.
 */
export function installAppHomeFullLoad(win: WindowLike, inApp: () => boolean = isAndroidAppSession): () => void {
  const onClick = (event: ClickLike) => {
    const element = event.target as { closest?: (selector: string) => Element | null } | null;
    const anchor = typeof element?.closest === "function" ? element.closest("a[href]") : null;
    if (!anchor) return;
    const url = homeFullLoadUrl(
      {
        href: anchor.getAttribute("href"),
        target: anchor.getAttribute("target"),
        download: anchor.hasAttribute("download"),
        button: event.button,
        modified: event.metaKey || event.ctrlKey || event.shiftKey || event.altKey,
        defaultPrevented: event.defaultPrevented,
      },
      win.location.href,
      inApp(),
    );
    if (!url) return;
    event.preventDefault();
    event.stopPropagation();
    win.location.assign(url);
  };
  win.addEventListener("click", onClick, true);
  return () => win.removeEventListener("click", onClick, true);
}

/** Window event: the Store was tapped and its page is loading (the tab bar answers the tap at once). */
export const APP_STORE_OPENING_EVENT = "esimprove:app-store-opening";

/**
 * Android app only: links back to the home page do a full page load, of the
 * Store alone (appStoreUrl). Not needed when the open page already allows
 * Google Play prices: the Store then opens in place, without a reload.
 * Renders nothing.
 */
export function AppHomeFullLoad() {
  useEffect(() => {
    const win: WindowLike = {
      location: {
        get href() {
          return window.location.href;
        },
        assign: (url) => {
          window.dispatchEvent(new Event(APP_STORE_OPENING_EVENT));
          window.location.assign(appStoreUrl(url));
        },
      },
      addEventListener: (type, listener, capture) => window.addEventListener(type, listener as (event: MouseEvent) => void, capture),
      removeEventListener: (type, listener, capture) => window.removeEventListener(type, listener as (event: MouseEvent) => void, capture),
    };
    return installAppHomeFullLoad(win, () => isAndroidAppSession() && !pageAllowsPlayPrices());
  }, []);
  return null;
}
