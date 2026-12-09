"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "@/components/i18n-provider";
import {
  ANDROID_APP_SOURCE_PARAM,
  ANDROID_APP_SOURCE_VALUE,
  ANDROID_APP_STORAGE_KEY,
  ANDROID_PACKAGE_NAME,
  appGateView,
  type AndroidPurchaseMode,
} from "@/lib/android-app";

/**
 * True when this tab was opened by the Esimprove Android app (TWA). The app
 * opens its start URL with ?source=android-app, and Chrome sets the referrer
 * to android-app://<package>. The flag lives in sessionStorage only: it is
 * not a cookie, is not sent to the server and ends with the tab. (A cookie
 * would not work: a TWA shares Chrome's cookie jar, so it would also change
 * the website in the user's normal Chrome tabs.)
 */
export function isAndroidAppSession(): boolean {
  try {
    return window.sessionStorage.getItem(ANDROID_APP_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Records the app context on the first page the app opens. The boot script in
 * the root layout (androidAppBootScript) already does this before paint; this
 * is a fallback in case that script did not run.
 */
export function AndroidAppDetector() {
  useEffect(() => {
    try {
      const fromQuery =
        new URLSearchParams(window.location.search).get(ANDROID_APP_SOURCE_PARAM) === ANDROID_APP_SOURCE_VALUE;
      const fromReferrer = document.referrer.startsWith(`android-app://${ANDROID_PACKAGE_NAME}`);
      if (fromQuery || fromReferrer) window.sessionStorage.setItem(ANDROID_APP_STORAGE_KEY, "1");
    } catch {
      // Storage unavailable: behave as the website.
    }
  }, []);
  return null;
}

/**
 * Purchase switch for the Android app, rendered by the cart and checkout
 * layouts only when ANDROID_APP_PURCHASE_MODE is "website_only" or
 * "whop_only". In the default "in_app" mode the layouts do not render it at
 * all. On the website (any normal browser) it always renders its children.
 *
 * Inside the app, on a path isAppBlockedPath() blocks, it shows a neutral
 * notice with no link or text about where or how to pay (Play Payments policy,
 * section 4). Until hydration the blocked content is already hidden by
 * app-only CSS (`[data-app-purchase-guard]` in app/android-app.css), so no
 * payment form is drawn inside the app.
 */
export function AppPurchaseGate({ mode, children }: { mode: AndroidPurchaseMode; children: ReactNode }) {
  const pathname = usePathname();
  const [inApp, setInApp] = useState<boolean | null>(null);

  useEffect(() => {
    // Read after mount: sessionStorage is not available during server rendering.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInApp(isAndroidAppSession());
  }, []);

  const view = appGateView(mode, pathname, inApp);
  if (view === "notice") return <AppPurchaseNotice mode={mode} />;
  if (view === "guarded") {
    return (
      <div data-app-purchase-guard="" style={{ display: "contents" }}>
        {children}
      </div>
    );
  }
  return <>{children}</>;
}

/**
 * The neutral notice shown instead of a blocked page inside the app. It says
 * nothing about where or how to pay and links only to the customer's own
 * eSIMs and orders.
 */
export function AppPurchaseNotice({ mode }: { mode: AndroidPurchaseMode }) {
  const { t, href } = useI18n();
  const methodOnly = mode === "whop_only";
  return (
    <section className="not-found" aria-labelledby="app-purchase-title" data-app-purchase-notice="">
      <h1 id="app-purchase-title">{t(methodOnly ? "appPurchase.methodTitle" : "appPurchase.title")}</h1>
      <p className="lead">{t(methodOnly ? "appPurchase.methodBody" : "appPurchase.body")}</p>
      <div className="hero-actions">
        <Link className="button" href={href("/portal")}>
          {t("appPurchase.portalCta")}
        </Link>
        <Link className="button button-ghost" href={href("/orders")}>
          {t("appHub.findOrder")}
        </Link>
      </div>
    </section>
  );
}

function isHomePath(pathname: string | null): boolean {
  return pathname === "/" || pathname === "/es" || pathname === "/fr" || pathname === "/ar";
}

const HUB_LINKS = [
  { path: "/portal", key: "appHub.myEsims", hint: "appHub.myEsimsHint" },
  { path: "/orders", key: "appHub.findOrder", hint: "appHub.findOrderHint" },
  { path: "/guides/install-android", key: "appHub.installGuide", hint: "appHub.installGuideHint" },
  { path: "/compatibility", key: "appHub.compatibility", hint: "appHub.compatibilityHint" },
  { path: "/contact", key: "appHub.support", hint: "appHub.supportHint" },
  { path: "/delete-account", key: "appHub.deleteAccount", hint: "appHub.deleteAccountHint" },
] as const;

/**
 * After-purchase shortcuts at the top of the home page, inside the app only:
 * My eSIMs, find an order, Android install guide, compatibility, support and
 * account deletion. It renders nothing on the server and nothing in a normal
 * browser, so the website's HTML is unchanged. It only links to pages and
 * holds no personal data.
 */
export function AppHub() {
  const { t, href } = useI18n();
  const pathname = usePathname();
  const [inApp, setInApp] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInApp(isAndroidAppSession());
  }, []);

  if (!inApp || !isHomePath(pathname)) return null;
  return (
    <section className="app-hub" aria-labelledby="app-hub-title">
      <h2 id="app-hub-title">{t("appHub.title")}</h2>
      <ul className="app-hub-grid">
        {HUB_LINKS.map((link) => (
          <li key={link.path}>
            <Link className="app-hub-link" href={href(link.path)}>
              <strong>{t(link.key)}</strong>
              <span>{t(link.hint)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
