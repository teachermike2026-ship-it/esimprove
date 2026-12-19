"use client";

import { useState } from "react";
import { AppLogoMark, AppWordmark } from "@/components/app-shop/store-parts";
import { useI18n } from "@/components/i18n-provider";
import { appStoreUrl } from "@/lib/app-store-link";

/**
 * Android app only: the top of the sign-in screens, a back arrow and the
 * original logo, like an app screen. Back goes to the screen before; with none
 * (opened from a link) it goes to the Store.
 */
export function AppAuthBar() {
  const { t, href } = useI18n();
  return (
    <div className="es-auth-bar" data-app-only="block" hidden>
      <button
        type="button"
        className="es-auth-back"
        aria-label={t("appStore.back")}
        onClick={() => {
          if (window.history.length > 1) window.history.back();
          else window.location.assign(appStoreUrl(href("/")));
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <p className="es-auth-brand">
        <AppLogoMark idPrefix="auth" />
        <AppWordmark />
      </p>
    </div>
  );
}

/** Android app only: shows or hides the typed password (the eye in the field). */
export function AppShowPassword({ inputId }: { inputId: string }) {
  const { t } = useI18n();
  const [shown, setShown] = useState(false);
  return (
    <button
      type="button"
      className="es-auth-eye"
      data-app-only="block"
      hidden
      aria-label={t(shown ? "appStore.hidePassword" : "appStore.showPassword")}
      aria-pressed={shown}
      onClick={() => {
        const input = document.getElementById(inputId);
        if (!(input instanceof HTMLInputElement)) return;
        input.type = shown ? "password" : "text";
        setShown(!shown);
      }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        {shown ? null : <path d="M4 4l16 16" />}
      </svg>
    </button>
  );
}
