"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CloseMenusOnNavigate } from "@/components/close-menus-on-navigate";
import { AndroidAppDetector } from "@/components/android-app-context";
import { AppHomeFullLoad } from "@/components/app-home-full-load";

/** True for the back office, which renders its own full-screen shell. */
export function isAdminPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return /^\/(?:[a-z]{2}\/)?admin(?:\/|$)/.test(pathname);
}

/**
 * Storefront chrome (header, page container, footer) around every page except
 * the admin, which uses the full viewport like the Reference B dashboard.
 * Header and footer stay server components; they are passed in as props.
 */
export function SiteChrome({
  header,
  footer,
  tabBar,
  children,
}: {
  header: ReactNode;
  footer: ReactNode;
  /** Android app only: the bottom tab bar (hidden on the website). */
  tabBar?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  if (isAdminPath(pathname)) {
    return (
      <div id="main" className="admin-root">
        {children}
      </div>
    );
  }
  return (
    <>
      <CloseMenusOnNavigate />
      <AndroidAppDetector />
      <AppHomeFullLoad />
      {header}
      <main id="main" className="container page-main">
        {children}
      </main>
      {footer}
      {tabBar}
    </>
  );
}
