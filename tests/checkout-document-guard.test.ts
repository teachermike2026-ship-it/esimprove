import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isCheckoutDocumentPath } from "@/components/checkout-document-guard";

describe("checkout document guard", () => {
  it("treats every checkout page, in every locale, as a checkout document", () => {
    for (const path of ["/checkout", "/checkout/pay/pay_1", "/checkout/success", "/fr/checkout", "/ar/checkout/pay/x", "/es/checkout"]) {
      expect(isCheckoutDocumentPath(path)).toBe(true);
    }
  });

  it("reloads documents that started outside checkout (cart, plans, home)", () => {
    for (const path of ["/", "/cart", "/plans/japan-1gb", "/fr", "/fr/cart", "/checkoutx", "/fr/checkoutx"]) {
      expect(isCheckoutDocumentPath(path)).toBe(false);
    }
  });

  it("is mounted for every checkout page and the cart enters checkout with a full page load", () => {
    expect(readFileSync("app/checkout/layout.tsx", "utf8")).toContain("<CheckoutDocumentGuard />");
    const cart = readFileSync("app/cart/page.tsx", "utf8");
    expect(cart).toMatch(/<a className="button button-wide" href=\{href\("\/checkout"\)\}>/);
    expect(cart).not.toMatch(/<Link[^>]*href=\{href\("\/checkout"\)\}/);
  });
});
