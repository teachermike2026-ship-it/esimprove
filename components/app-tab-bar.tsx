"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { APP_STORE_OPENING_EVENT } from "@/components/app-home-full-load";
import { useI18n } from "@/components/i18n-provider";
import { useLikes } from "@/lib/app-likes";
import { appStoreUrl, pageAllowsPlayPrices } from "@/lib/app-store-link";
import { APP_TABS, activeAppTab, appTabIndex, type AppTabId } from "@/lib/app-tabs";

const ICONS: Record<AppTabId, ReactNode> = {
  // Bag.
  shop: (
    <>
      <path d="M5 8h14l-1 12H6z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  // SIM card.
  esims: (
    <>
      <path d="M8 3h7l4 4v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <rect x="9.5" y="11" width="5" height="6" rx="1" />
    </>
  ),
  // Person.
  account: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
    </>
  ),
};

/** The last tab shown, kept for the next page (the Store loads as a full page). */
export const APP_TAB_MEMORY_KEY = "esimprove:app-tab";
/** Same easing as the demo's page and pill movements. */
const EASE_OUT = "cubic-bezier(.2,.9,.25,1)";
const PILL_EASE = "cubic-bezier(.3,.8,.3,1)";
/** A page that started leaving but was not replaced is put back after this long. */
const LEAVE_SAFETY_MS = 1500;
/** A tapped tab whose page never came gives its highlight back after this long. */
const TAP_SAFETY_MS = 10_000;

const never = () => () => undefined;

function inApp(): boolean {
  return document.documentElement.getAttribute("data-android-app") === "1";
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function rtlSign(): number {
  return document.documentElement.dir === "rtl" ? -1 : 1;
}

/**
 * Every running movement on the page area stops and the page goes back to
 * its full size and place. Called before any new movement starts, when a new
 * page arrives, when the browser restores a page from its cache, and after
 * LEAVE_SAFETY_MS, so a tab switch can never end on a shrunken page.
 */
export function settlePage(main: Element | null): void {
  if (!main) return;
  for (const animation of main.getAnimations()) animation.cancel();
  (main as HTMLElement).style.removeProperty("transform");
  (main as HTMLElement).style.removeProperty("opacity");
}

function readMemory(): number | null {
  try {
    const value = window.sessionStorage.getItem(APP_TAB_MEMORY_KEY);
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
}

function writeMemory(index: number): void {
  try {
    window.sessionStorage.setItem(APP_TAB_MEMORY_KEY, String(index));
  } catch {
    // No session storage: the pill simply starts in place.
  }
}

/**
 * Android app only: the floating glass tab bar (Store, My eSIMs, Profile).
 * Rendered with `hidden`; only app/android-app-tabs.css shows it, scoped to
 * html[data-android-app="1"], so the website never displays it.
 *
 * Like the app demo: the white pill stretches as it slides to the new tab,
 * the new tab's icon hops, the old page slides out and the new one slides in
 * from the side of the tapped tab. The heart count shows on My eSIMs.
 */
export function AppTabBar() {
  const { t, href } = useI18n();
  const active = activeAppTab(usePathname(), useSearchParams()?.get("next"));
  const index = appTabIndex(active);
  const likes = useLikes();
  const pill = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const leaveTimer = useRef<number | undefined>(undefined);
  const tapTimer = useRef<number | undefined>(undefined);
  const pillAt = useRef<number | null>(null);
  // In the app the Store link asks for the Store alone, and opens it in place
  // where the open page allows Google Play prices. The server HTML keeps "/".
  const app = useSyncExternalStore(never, inApp, () => false);
  const inPlace = useSyncExternalStore(never, () => inApp() && pageAllowsPlayPrices(), () => false);
  // The tapped tab lights up at once, like in any app, not when its page arrives.
  const [tapped, setTapped] = useState<number | null>(null);
  const lit = tapped ?? index;

  // The pill slides to the lit tab.
  useLayoutEffect(() => {
    const from = pillAt.current ?? readMemory();
    pillAt.current = lit;
    if (!inApp() || from === null || from === lit || !Number.isInteger(from)) return;
    const quick = reducedMotion();
    const sign = rtlSign();
    const at = (position: number) => `translateX(${position * 100 * sign}%)`;
    pill.current?.animate(
      [
        { transform: at(from) },
        { transform: `${at((from + lit) / 2)} scaleX(1.3) scaleY(.92)`, offset: 0.45 },
        { transform: at(lit) },
      ],
      { duration: quick ? 1 : 420, easing: PILL_EASE },
    );
  }, [lit]);

  // A new page: bring it in from the side of its tab.
  useLayoutEffect(() => {
    const from = shown.current ?? readMemory();
    shown.current = index;
    writeMemory(index);
    window.clearTimeout(leaveTimer.current);
    window.clearTimeout(tapTimer.current);
    // The page arrived: the highlight follows the page again.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTapped(null);
    const main = document.getElementById("main");
    settlePage(main);
    if (!inApp() || from === null || from === index || !Number.isInteger(from)) return;
    const quick = reducedMotion();
    const sign = rtlSign();
    if (quick || !main) return;
    const direction = (index > from ? 1 : -1) * sign;
    main.animate(
      [
        { transform: `translateX(${direction * 12}%)`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 320, easing: EASE_OUT },
    );
  }, [index]);

  // A page restored from the browser's cache comes back whole.
  useEffect(() => {
    const restore = () => settlePage(document.getElementById("main"));
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.clearTimeout(leaveTimer.current);
      window.clearTimeout(tapTimer.current);
    };
  }, []);

  const leave = (target: number) => {
    if (target === index || !inApp()) return;
    setTapped(target);
    window.clearTimeout(tapTimer.current);
    tapTimer.current = window.setTimeout(() => setTapped(null), TAP_SAFETY_MS);
    if (reducedMotion()) return;
    const main = document.getElementById("main");
    if (!main) return;
    settlePage(main);
    const direction = (target > index ? 1 : -1) * rtlSign();
    // A small nudge only: the page stays readable until the next one arrives,
    // however long the network takes, so a tab switch never shows an empty page.
    main.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: `translateX(${-direction * 4}%)`, opacity: 0.6 },
      ],
      { duration: 220, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" },
    );
    window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => settlePage(document.getElementById("main")), LEAVE_SAFETY_MS);
  };

  // The Store opened with a full page load (the click never reaches its link).
  const leaveRef = useRef(leave);
  useEffect(() => {
    leaveRef.current = leave;
  });
  useEffect(() => {
    const opening = () => leaveRef.current(appTabIndex("shop"));
    window.addEventListener(APP_STORE_OPENING_EVENT, opening);
    return () => window.removeEventListener(APP_STORE_OPENING_EVENT, opening);
  }, []);

  return (
    <nav
      className="es-app-tabbar"
      aria-label={t("appTabs.label")}
      data-app-tabs=""
      style={{ "--es-tab-index": lit, "--es-tab-count": APP_TABS.length } as CSSProperties}
      hidden
    >
      <span ref={pill} className="es-app-tab-pill" aria-hidden="true" />
      {APP_TABS.map((tab, position) => (
        <Link
          key={tab.id}
          className="es-app-tab"
          href={app && tab.id === "shop" ? appStoreUrl(href(tab.path)) : href(tab.path)}
          // The Store holds nothing personal, so it can be ready before the tap.
          prefetch={inPlace && tab.id === "shop" && active !== "shop"}
          aria-current={tab.id === active ? "page" : undefined}
          data-active={position === lit ? "" : undefined}
          onClick={() => leave(position)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            {ICONS[tab.id]}
          </svg>
          <span className="es-app-tab-label">{t(tab.labelKey)}</span>
          {tab.id === "esims" ? (
            <span className="es-app-tab-badge" data-on={likes.length > 0 ? "" : undefined} aria-hidden="true">
              {likes.length}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
