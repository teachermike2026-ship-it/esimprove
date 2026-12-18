"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useI18n } from "@/components/i18n-provider";
import { APP_TABS, activeAppTab, type AppTabId } from "@/lib/app-tabs";

const ICONS: Record<AppTabId, ReactNode> = {
  // Shopping bag.
  shop: (
    <>
      <path d="M5.5 8h13l-.9 11.1a2 2 0 0 1-2 1.9H8.4a2 2 0 0 1-2-1.9L5.5 8Z" />
      <path d="M9 10V7a3 3 0 0 1 6 0v3" />
    </>
  ),
  // Stacked cards: one eSIM card in front of another.
  esims: (
    <>
      <rect x="4" y="8" width="13" height="12" rx="2.2" />
      <path d="M7.5 5h10.3A2.2 2.2 0 0 1 20 7.2V16" />
      <path d="M7.5 12.5h6M7.5 15.5h3.5" />
    </>
  ),
  // ID card.
  account: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <circle cx="9" cy="11" r="2.2" />
      <path d="M5.8 16.2a3.4 3.4 0 0 1 6.4 0M14.5 10h3.5M14.5 13.5h3.5" />
    </>
  ),
};

/**
 * Android app only: the floating glass tab bar (Store, My eSIMs, Profile).
 * Rendered with `hidden`; only app/android-app-tabs.css shows it, scoped to
 * html[data-android-app="1"], so the website never displays it.
 *
 * The light pill behind the active tab slides to the tapped tab at once
 * (before the next page arrives) and the tapped icon bounces once.
 */
export function AppTabBar() {
  const { t, href } = useI18n();
  const active = activeAppTab(usePathname(), useSearchParams()?.get("next"));
  // The tab just tapped, while its page loads; ignored once the page changes.
  const [tapped, setTapped] = useState<{ id: AppTabId; from: AppTabId } | null>(null);
  const [bounce, setBounce] = useState<{ id: AppTabId; n: number } | null>(null);
  const shown = tapped && tapped.from === active ? tapped.id : active;
  const index = Math.max(0, APP_TABS.findIndex((tab) => tab.id === shown));

  return (
    <nav
      className="es-app-tabbar"
      aria-label={t("appTabs.label")}
      data-app-tabs=""
      style={{ "--es-tab-index": index, "--es-tab-count": APP_TABS.length } as CSSProperties}
      hidden
    >
      <span className="es-app-tab-pill" aria-hidden="true" />
      {APP_TABS.map((tab) => (
        <Link
          key={tab.id}
          className="es-app-tab"
          href={href(tab.path)}
          prefetch={false}
          aria-current={tab.id === active ? "page" : undefined}
          data-active={tab.id === shown ? "" : undefined}
          onClick={() => {
            setTapped({ id: tab.id, from: active });
            setBounce((last) => ({ id: tab.id, n: (last?.n ?? 0) + 1 }));
          }}
        >
          <svg
            key={bounce?.id === tab.id ? bounce.n : 0}
            className={bounce?.id === tab.id ? "es-app-tab-bounce" : undefined}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            {ICONS[tab.id]}
          </svg>
          <span>{t(tab.labelKey)}</span>
        </Link>
      ))}
    </nav>
  );
}
