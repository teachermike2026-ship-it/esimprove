import type { ReactNode } from "react";
import { CheckoutDocumentGuard } from "@/components/checkout-document-guard";
import { AppPurchaseGate } from "@/components/android-app-context";
import { androidPurchaseMode } from "@/lib/android-app";

/**
 * Every checkout page must run under checkout's own CSP and Permissions-Policy
 * (Whop's card form, Apple Pay, Google Pay). See CheckoutDocumentGuard.
 */
export default function CheckoutLayout({ children }: { children: ReactNode }) {
  const mode = androidPurchaseMode();
  return (
    <>
      <CheckoutDocumentGuard />
      {/* Default "in_app": checkout renders exactly as before. The other modes
          only change tabs the Android app opened; see
          docs/android/PAYMENTS_OPEN_QUESTION.md. */}
      {mode === "in_app" ? children : <AppPurchaseGate mode={mode}>{children}</AppPurchaseGate>}
    </>
  );
}
