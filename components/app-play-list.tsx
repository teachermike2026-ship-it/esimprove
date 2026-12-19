"use client";

import { useEffect, type ReactNode } from "react";
import { AppPart } from "@/components/app-part";
import { APP_CHECK_EVENT, PLAY_BILLING_ATTRIBUTE, withAndroidAppSource } from "@/lib/android-app";

/*
 * Android app (play_billing) only: the app shows only plans in the Google Play
 * list. The server renders the same page for the website and the app; these
 * markers let app-only CSS (app/android-app-play-list.css) pick what the app
 * shows. In a normal browser nothing changes:
 * - [data-play-unlisted]: a plan or destination the app does not show;
 * - [data-play-web]: website version of a count or list, hidden in the app;
 * - [data-play-only="inline|block|grid"][hidden]: app version, shown only in the app.
 */

/** A count with its app version: "12 plans" on the website, "3 plans" in the app. */
export function PlayCount({ web, app }: { web: ReactNode; app: ReactNode }) {
  return (
    <>
      <span data-play-web="">{web}</span>
      <span data-play-only="inline" hidden>
        <AppPart>{app}</AppPart>
      </span>
    </>
  );
}

function inPlayApp(): boolean {
  return document.documentElement.getAttribute(PLAY_BILLING_ATTRIBUTE) === "play";
}

/**
 * On a plan page that is not in the Play list: inside the app, the plan is not
 * shown; the app goes to `target` (the destination, or home) instead. A cover
 * hides the page until then. On the website it renders nothing visible and
 * does nothing.
 */
export function AppUnlistedRedirect({ target }: { target: string }) {
  useEffect(() => {
    const go = () => {
      if (!inPlayApp()) return;
      window.location.replace(withAndroidAppSource(target, true));
    };
    go();
    // The app can also be recognised a moment later (Google Play checkout check).
    window.addEventListener(APP_CHECK_EVENT, go);
    return () => window.removeEventListener(APP_CHECK_EVENT, go);
  }, [target]);
  return <div className="app-play-redirect-cover" data-play-only="block" data-play-redirect={target} hidden aria-hidden="true" />;
}

/**
 * A list rendered twice: the website version, and the Android app version
 * (plans in the Google Play list only). Use only in play_billing mode; in a
 * normal browser the app version stays hidden.
 */
export function PlayListSwitch({ web, app }: { web: ReactNode; app: ReactNode }) {
  return (
    <>
      <div data-play-web="">{web}</div>
      <div data-play-only="block" hidden>
        {app}
      </div>
    </>
  );
}

/**
 * Drop-down options of destinations without plans in the app
 * (<option data-play-unlisted>): CSS cannot hide an option in every phone's
 * picker, so inside the app they also get the `hidden` property. Renders nothing.
 */
export function AppHideUnlistedOptions() {
  useEffect(() => {
    const hide = () => {
      if (!inPlayApp()) return;
      document.querySelectorAll<HTMLOptionElement>("option[data-play-unlisted]").forEach((option) => {
        option.hidden = true;
        option.disabled = true;
      });
    };
    hide();
    window.addEventListener(APP_CHECK_EVENT, hide);
    return () => window.removeEventListener(APP_CHECK_EVENT, hide);
  }, []);
  return null;
}
