"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "@/components/i18n-provider";
import {
  ANDROID_APP_SOURCE_PARAM,
  ANDROID_APP_SOURCE_VALUE,
  ANDROID_PACKAGE_NAME,
} from "@/lib/android-app";

const STORAGE_KEY = "esimprove_android_app";

/**
 * True when this tab was opened by the Esimprove Android app (TWA). The app
 * opens its start URL with ?source=android-app, and Chrome sets the referrer
 * to android-app://<package>. The flag lives in sessionStorage only: it is
 * not a cookie, is not sent to the server and ends with the tab.
 */
export function isAndroidAppSession(): boolean {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Records the app context on the first page the app opens. */
export function AndroidAppDetector() {
  useEffect(() => {
    try {
      const fromQuery =
        new URLSearchParams(window.location.search).get(ANDROID_APP_SOURCE_PARAM) === ANDROID_APP_SOURCE_VALUE;
      const fromReferrer = document.referrer.startsWith(`android-app://${ANDROID_PACKAGE_NAME}`);
      if (fromQuery || fromReferrer) window.sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Storage unavailable: behave as the website.
    }
  }, []);
  return null;
}

function isPurchasePath(pathname: string | null): boolean {
  if (!pathname) return false;
  const path = pathname.replace(/^\/(?:es|fr|ar)(?=\/)/, "");
  // Order confirmation (/checkout/success) stays reachable: it shows what was bought.
  return path === "/checkout" || path.startsWith("/checkout/pay/") || path.startsWith("/checkout/crypto/");
}

/**
 * Consumption-only switch (ANDROID_APP_PURCHASE_MODE=website_only). Rendered
 * by the checkout layout only in that mode; in the default "in_app" mode the
 * layout does not render it at all, so checkout is unchanged. Inside the app
 * it replaces purchase pages with a neutral notice that has no link to an
 * external payment page (Play Payments policy, section 4). On the website it
 * renders checkout as usual.
 */
export function AppPurchaseGate({ children }: { children: ReactNode }) {
  const { t, href } = useI18n();
  const pathname = usePathname();
  const [inApp, setInApp] = useState(false);

  useEffect(() => {
    // Read after mount: sessionStorage is not available during server rendering.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInApp(isAndroidAppSession());
  }, []);

  if (!inApp || !isPurchasePath(pathname)) return <>{children}</>;
  return (
    <section className="not-found" aria-labelledby="app-purchase-title">
      <h1 id="app-purchase-title">{t("appPurchase.title")}</h1>
      <p className="lead">{t("appPurchase.body")}</p>
      <div className="hero-actions">
        <Link className="button" href={href("/portal")}>
          {t("appPurchase.portalCta")}
        </Link>
      </div>
    </section>
  );
}
