"use client";

import { useEffect } from "react";

/** Paths whose document carries the checkout CSP and Permissions-Policy. */
export function isCheckoutDocumentPath(pathname: string): boolean {
  const path = pathname.replace(/^\/(fr|es|ar)(?=\/|$)/, "") || "/";
  return path === "/checkout" || path.startsWith("/checkout/");
}

/**
 * The Content-Security-Policy and Permissions-Policy belong to the document
 * the browser originally loaded, not to the current URL. Next.js navigates
 * between pages without loading a new document, so a customer who reaches
 * checkout from the cart or a plan page keeps that page's policy
 * (`frame-src 'none'`, `payment=()`): Whop's card form and Apple Pay / Google
 * Pay are then blocked until a manual reload.
 *
 * This guard compares the URL the current document was loaded from with the
 * checkout funnel and, if the document came from elsewhere, replaces it once
 * with a real load of the same URL so checkout's own headers apply. It cannot
 * loop: after the reload the document URL is the checkout URL.
 */
export function CheckoutDocumentGuard() {
  useEffect(() => {
    const entry = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (!entry?.name) return;
    let documentPath: string;
    try {
      documentPath = new URL(entry.name).pathname;
    } catch {
      return;
    }
    if (!isCheckoutDocumentPath(documentPath)) {
      window.location.replace(window.location.href);
    }
  }, []);
  return null;
}
