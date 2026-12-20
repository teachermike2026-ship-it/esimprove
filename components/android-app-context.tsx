"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useI18n } from "@/components/i18n-provider";
import {
  APP_CHECK_ATTRIBUTE,
  APP_CHECK_EVENT,
  APP_CONTEXT_FIELDS,
  APP_PLAY_CHECKOUT_ATTRIBUTE,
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
 * The app flag once the Google Play checkout check (playCheckoutCheckScript)
 * has answered; null while it is still running.
 */
export function readAppSessionAfterCheck(): boolean | null {
  try {
    if (document.documentElement.hasAttribute(APP_CHECK_ATTRIBUTE)) return null;
  } catch {
    // No document: behave as the website.
  }
  return isAndroidAppSession();
}

function onAppCheck(listener: () => void): () => void {
  window.addEventListener(APP_CHECK_EVENT, listener);
  return () => window.removeEventListener(APP_CHECK_EVENT, listener);
}

/**
 * True in the Android app. Scripts of other companies (Google Analytics,
 * PostHog) are never loaded there, whatever was chosen in Cookie settings.
 */
export function useAndroidAppTab(): boolean {
  return useSyncExternalStore(onAppCheck, isAndroidAppSession, () => false);
}

/** What a checkout request tells the server about the app (see AppPaymentContextFields). */
export function readAppPaymentContext(): { playCheckout: boolean; appSession: boolean } {
  let playCheckout = false;
  try {
    playCheckout = document.documentElement.getAttribute(APP_PLAY_CHECKOUT_ATTRIBUTE) === "1";
  } catch {
    playCheckout = false;
  }
  return { playCheckout, appSession: isAndroidAppSession() };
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
    // While the Google Play checkout check runs (playCheckoutCheckScript), stay
    // "guarded" (hidden): the answer may turn this tab into the app.
    const read = () => {
      const value = readAppSessionAfterCheck();
      if (value !== null) setInApp(value);
    };
    read();
    window.addEventListener(APP_CHECK_EVENT, read);
    return () => window.removeEventListener(APP_CHECK_EVENT, read);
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
 * Hidden checkout form fields telling the server the request came from the app
 * (defence in depth: createCheckoutAction refuses card and crypto then). In a
 * normal browser both stay empty, so the website checkout is unchanged.
 */
export function AppPaymentContextFields() {
  const [context, setContext] = useState({ playCheckout: false, appSession: false });

  useEffect(() => {
    const read = () => setContext(readAppPaymentContext());
    read();
    window.addEventListener(APP_CHECK_EVENT, read);
    return () => window.removeEventListener(APP_CHECK_EVENT, read);
  }, []);

  return (
    <>
      <input type="hidden" name={APP_CONTEXT_FIELDS.playCheckout} value={context.playCheckout ? "1" : ""} />
      <input type="hidden" name={APP_CONTEXT_FIELDS.appSession} value={context.appSession ? "1" : ""} />
    </>
  );
}

/**
 * The neutral notice shown instead of a blocked page inside the app. It says
 * nothing about where or how to pay and links only to the customer's own
 * eSIMs and orders.
 */
export function AppPurchaseNotice({ mode }: { mode: AndroidPurchaseMode }) {
  const { t, href } = useI18n();
  const methodOnly = mode === "whop_only";
  if (mode === "play_billing") {
    // Plans are bought with Google Play on each plan page, not through a cart.
    return (
      <section className="not-found" aria-labelledby="app-purchase-title" data-app-purchase-notice="">
        <h1 id="app-purchase-title">{t("appPurchase.playTitle")}</h1>
        <p className="lead">{t("appPurchase.playBody")}</p>
        <div className="hero-actions">
          <Link className="button" href={href("/plans")}>
            {t("appPurchase.playCta")}
          </Link>
          <Link className="button button-ghost" href={href("/portal")}>
            {t("appPurchase.portalCta")}
          </Link>
        </div>
      </section>
    );
  }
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
