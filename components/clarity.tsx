"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { readAppSessionAfterCheck } from "@/components/android-app-context";
import { useAnalyticsConsent } from "@/components/analytics-tracker";
import { APP_CHECK_EVENT } from "@/lib/android-app";
import { CLARITY_SCRIPT_ORIGIN, isClarityPrivatePath } from "@/lib/clarity";
import { splitLocalePath } from "@/lib/i18n/config";

type ClarityQueue = ((...args: unknown[]) => void) & { q?: unknown[] };
type ClarityWindow = Window & { clarity?: ClarityQueue };

const SCRIPT_ID = "clarity-tag";

function isPrivateUrl(value: string | URL): boolean {
  try {
    const url = new URL(value, window.location.href);
    return url.origin === window.location.origin && isClarityPrivatePath(splitLocalePath(url.pathname).pathname);
  } catch {
    return true;
  }
}

function stopClarity() {
  (window as ClarityWindow).clarity?.("stop");
}

/**
 * Clarity records the page address. It is stopped before an in-site move to a
 * private page, so order and reset codes never reach it, and it stays stopped
 * until the next full page load.
 */
function guardPrivatePages() {
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function guarded(this: History, data: unknown, unused: string, url?: string | URL | null) {
      if (url && isPrivateUrl(url)) stopClarity();
      return original.call(this, data, unused, url);
    };
  }
  // Back/forward has already changed the address here: start again without Clarity.
  window.addEventListener("popstate", () => {
    if (isPrivateUrl(window.location.href)) window.location.reload();
  });
}

export function ClarityLoader({ projectId, consentVersion, nonce }: { projectId: string; consentVersion: string; nonce?: string }) {
  const consented = useAnalyticsConsent(consentVersion);
  const pathname = usePathname();

  useEffect(() => {
    if (!projectId) return;
    if (!consented) {
      const clarity = (window as ClarityWindow).clarity;
      clarity?.("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
      stopClarity();
      return;
    }
    const load = () => {
      if (readAppSessionAfterCheck() !== false || document.getElementById(SCRIPT_ID)) return;
      if (isPrivateUrl(window.location.href)) return;
      // The previous page's address is recorded too.
      if (document.referrer && isPrivateUrl(document.referrer)) return;
      guardPrivatePages();
      const target = window as ClarityWindow;
      if (!target.clarity) {
        const queue: ClarityQueue = (...args: unknown[]) => {
          (queue.q = queue.q ?? []).push(args);
        };
        target.clarity = queue;
      }
      target.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.async = true;
      script.src = `${CLARITY_SCRIPT_ORIGIN}/tag/${encodeURIComponent(projectId)}`;
      if (nonce) script.nonce = nonce;
      document.head.appendChild(script);
    };
    window.addEventListener(APP_CHECK_EVENT, load);
    load();
    return () => window.removeEventListener(APP_CHECK_EVENT, load);
  }, [consented, projectId, nonce, pathname]);

  return null;
}
