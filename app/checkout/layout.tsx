import type { ReactNode } from "react";
import { CheckoutDocumentGuard } from "@/components/checkout-document-guard";
import { AppPurchaseGate } from "@/components/android-app-context";
import { androidPurchaseMode } from "@/lib/android-app";

/**
 * Every checkout page must run under checkout's own CSP and Permissions-Policy
 * (Whop's card form, Apple Pay, Google Pay). See CheckoutDocumentGuard.
 */
export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <CheckoutDocumentGuard />
      {/* Default "in_app": checkout renders exactly as before. See
          docs/android/PAYMENTS_OPEN_QUESTION.md for the "website_only" switch. */}
      {androidPurchaseMode() === "website_only" ? (
        <AppPurchaseGate>{children}</AppPurchaseGate>
      ) : (
        children
      )}
    </>
  );
}
