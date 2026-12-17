"use client";

import { useEffect, useRef } from "react";
import { readAppSessionAfterCheck } from "@/components/android-app-context";
import { useI18n } from "@/components/i18n-provider";
import { APP_CHECK_EVENT } from "@/lib/android-app";
import {
  isTrustpilotImpression,
  trustpilotLocale,
  TRUSTPILOT_BUSINESS_UNIT_ID,
  TRUSTPILOT_HEIGHT_PX,
  TRUSTPILOT_REVIEW_URL,
  TRUSTPILOT_SCRIPT_ID,
  TRUSTPILOT_SCRIPT_SRC,
  TRUSTPILOT_TEMPLATE_ID,
} from "@/lib/trustpilot";

type TrustpilotWindow = Window & {
  Trustpilot?: { loadFromElement?: (element: HTMLElement, force?: boolean) => void };
};

const FALLBACK_LINK = `<a href="${TRUSTPILOT_REVIEW_URL}" target="_blank" rel="noopener">Trustpilot</a>`;

/**
 * Loads Trustpilot's script once per tab, from the root layout. The website and
 * the Android app get the same HTML, so the script is added in the browser,
 * after the app check has answered, and never in the app.
 */
export function TrustpilotScript() {
  useEffect(() => {
    const dropImpression = (event: MessageEvent) => {
      if (isTrustpilotImpression(event.origin, event.data)) event.stopImmediatePropagation();
    };
    const load = () => {
      if (readAppSessionAfterCheck() !== false) return;
      if (document.getElementById(TRUSTPILOT_SCRIPT_ID)) return;
      const script = document.createElement("script");
      script.id = TRUSTPILOT_SCRIPT_ID;
      script.src = TRUSTPILOT_SCRIPT_SRC;
      script.async = true;
      document.body.appendChild(script);
    };
    // Registered before the script, so it runs before Trustpilot's own listener.
    window.addEventListener("message", dropImpression, true);
    window.addEventListener(APP_CHECK_EVENT, load);
    load();
    return () => {
      window.removeEventListener("message", dropImpression, true);
      window.removeEventListener(APP_CHECK_EVENT, load);
    };
  }, []);
  return null;
}

/**
 * Review Collector box. `data-web-only` hides it in the Android app
 * (app/android-app-simple.css). The link stays if the script cannot load;
 * React does not manage it, because Trustpilot replaces it with an iframe.
 */
export function TrustpilotWidget({ className }: { className?: string }) {
  const { locale } = useI18n();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Pages opened by in-site navigation, after the script has already run.
    // Before that, the script finds every widget by itself.
    if (ref.current) (window as TrustpilotWindow).Trustpilot?.loadFromElement?.(ref.current);
  }, [locale]);

  return (
    <div
      className={className ? `es-trustpilot ${className}` : "es-trustpilot"}
      data-web-only=""
      style={{ minHeight: TRUSTPILOT_HEIGHT_PX }}
    >
      <div
        key={locale}
        ref={ref}
        className="trustpilot-widget"
        data-locale={trustpilotLocale(locale)}
        data-template-id={TRUSTPILOT_TEMPLATE_ID}
        data-businessunit-id={TRUSTPILOT_BUSINESS_UNIT_ID}
        data-style-height={`${TRUSTPILOT_HEIGHT_PX}px`}
        data-style-width="100%"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: FALLBACK_LINK }}
      />
    </div>
  );
}
