import type { ReactNode } from "react";
import { CheckoutDocumentGuard } from "@/components/checkout-document-guard";

/**
 * Every checkout page must run under checkout's own CSP and Permissions-Policy
 * (Whop's card form, Apple Pay, Google Pay). See CheckoutDocumentGuard.
 */
export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <CheckoutDocumentGuard />
      {children}
    </>
  );
}
