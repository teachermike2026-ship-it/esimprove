"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { useI18n } from "@/components/i18n-provider";
import { APP_TABS, activeAppTab, type AppTabId } from "@/lib/app-tabs";

const ICONS: Record<AppTabId, ReactNode> = {
  shop: (
    <>
      <path d="M5 8h14l1 12H4L5 8Z" />
      <path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" />
    </>
  ),
  esims: (
    <>
      <path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
      <path d="M9 12h6v5H9zM12 12v5" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.3a2.5 2.5 0 0 1 4.9.7c0 1.7-2.5 2-2.5 3.6M12 16.8v.1" />
    </>
  ),
  account: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
    </>
  ),
};

/**
 * Android app only: the fixed bottom tab bar. Rendered with `hidden`; only
 * app/android-app-tabs.css shows it, scoped to html[data-android-app="1"], so
 * the website never displays it.
 */
export function AppTabBar() {
  const { t, href } = useI18n();
  const active = activeAppTab(usePathname(), useSearchParams()?.get("next"));
  return (
    <nav className="es-app-tabbar" aria-label={t("appTabs.label")} data-app-tabs="" hidden>
      {APP_TABS.map((tab) => (
        <Link
          key={tab.id}
          className="es-app-tab"
          href={href(tab.path)}
          prefetch={false}
          aria-current={tab.id === active ? "page" : undefined}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            {ICONS[tab.id]}
          </svg>
          <span>{t(tab.labelKey)}</span>
        </Link>
      ))}
    </nav>
  );
}
