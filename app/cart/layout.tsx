import type { ReactNode } from "react";
import { AppPurchaseGate } from "@/components/android-app-context";
import { androidPurchaseMode } from "@/lib/android-app";

/**
 * The cart is a purchase page. In the default "in_app" mode this layout adds
 * nothing. With ANDROID_APP_PURCHASE_MODE=website_only, a cart opened inside
 * the Android app shows the neutral notice instead (browsers are unaffected).
 * See docs/android/PAYMENTS_OPEN_QUESTION.md.
 */
export default function CartLayout({ children }: { children: ReactNode }) {
  const mode = androidPurchaseMode();
  return mode === "in_app" ? children : <AppPurchaseGate mode={mode}>{children}</AppPurchaseGate>;
}
