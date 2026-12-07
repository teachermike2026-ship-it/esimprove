/**
 * Card checkout stays on esimprove.com: Whop's form is embedded on our own
 * payment page, customers are never redirected or linked to whop.com, and the
 * wallets Whop supports (Apple Pay / Google Pay) are allowed only there.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { redirectUrlForPayment } from "@/lib/checkout";
import {
  buildContentSecurityPolicy,
  CHECKOUT_PAYMENT_PERMISSIONS_POLICY,
} from "@/lib/security-headers";
import { dictionaries } from "@/lib/i18n/dictionaries";
import nextConfig from "../next.config";

describe("card checkout never leaves esimprove.com", () => {
  it("sends a Whop card payment to our own payment page, never to whop.com", () => {
    const url = redirectUrlForPayment({
      paymentId: "pay_local1",
      paymentStatus: "pending",
      provider: "whop",
      isMock: false,
      checkoutUrl: "https://whop.com/checkout/ch_abc123",
      orderNumber: "ES-261127-ABC123",
      accessToken: "A".repeat(43),
    });
    expect(url.startsWith("/checkout/pay/pay_local1?token=")).toBe(true);
    expect(url).not.toMatch(/whop\.com/);
  });

  it("the payment page and embedded form contain no link or redirect to Whop's hosted checkout", () => {
    const page = readFileSync("app/checkout/pay/[paymentId]/page.tsx", "utf8");
    const component = readFileSync("components/whop-embedded-checkout.tsx", "utf8");
    for (const source of [page, component]) {
      expect(source).not.toMatch(/href=\{[^}]*checkoutUrl/);
      expect(source).not.toMatch(/hostedCheckoutUrl|openHosted|securePay/);
      expect(source).not.toMatch(/window\.location(\.href)?\s*=\s*[^;]*checkout/i);
    }
    // The embedded Whop element is rendered on our page.
    expect(component).toMatch(/<CheckoutElement[ >/]/);
    expect(page).toContain("<WhopEmbeddedCheckout");
    // Whop returns the customer to our own confirmation page.
    expect(page).toMatch(/returnUrl: `\$\{appUrl\}\/checkout\/success\?/);
  });

  it("has no 'open the Whop checkout page instead' text in any language", () => {
    for (const dictionary of Object.values(dictionaries)) {
      expect(Object.keys(dictionary)).not.toContain("payment.openHosted");
    }
  });
});

describe("wallets on the payment step only", () => {
  it("allows the Payment Request API on the whole checkout funnel", async () => {
    const rules = await nextConfig.headers!();
    const policyFor = (source: string) =>
      rules
        .filter((rule) => rule.source === source)
        .flatMap((rule) => rule.headers)
        .filter((header) => header.key === "Permissions-Policy")
        .at(-1)?.value;
    expect(policyFor("/(.*)")).toContain("payment=()");
    expect(policyFor("/checkout/pay/:path*")).toBe(CHECKOUT_PAYMENT_PERMISSIONS_POLICY);
    expect(policyFor("/:locale(fr|es|ar)/checkout/pay/:path*")).toBe(CHECKOUT_PAYMENT_PERMISSIONS_POLICY);
    expect(CHECKOUT_PAYMENT_PERMISSIONS_POLICY).toContain('payment=(self "https://cdn.whop.com")');

    // The pay step is reached by redirect() inside a server action, which is a
    // client-side navigation: the document stays the one served for /checkout, so
    // its Permissions-Policy is what the embedded form runs under. Granting the
    // permission only on /checkout/pay left the form blocked until a manual reload.
    expect(policyFor("/checkout")).toBe(CHECKOUT_PAYMENT_PERMISSIONS_POLICY);
    expect(policyFor("/:locale(fr|es|ar)/checkout")).toBe(CHECKOUT_PAYMENT_PERMISSIONS_POLICY);

    // The checkout rules come last so they override the site-wide rule.
    const lastSources = rules.slice(-4).map((rule) => rule.source);
    expect(lastSources).toEqual([
      "/checkout",
      "/:locale(fr|es|ar)/checkout",
      "/checkout/pay/:path*",
      "/:locale(fr|es|ar)/checkout/pay/:path*",
    ]);
  });

  it("preloads Whop and opens the form from a 'Continue to pay' button, never an error screen", () => {
    const component = readFileSync("components/whop-embedded-checkout.tsx", "utf8");
    // Whop's script is fetched on mount, but the form is drawn only after a tap.
    expect(component).toMatch(/useEffect\(\(\) => \{\s*loader\.current = preload\(/);
    expect(component).toMatch(/\{elements \? \(\s*<WhopElements/);
    expect(component).toMatch(/onClick=\{open\}/);
    expect(component).toContain("labels.continueToPay");
    // Quiet retries inside a tap, then back to the same button (a tap retries).
    expect(component).toMatch(/setTimeout\(retry/);
    expect(component).toMatch(/attempts\.current < LOAD_ATTEMPTS/);
    expect(component).toMatch(/previous\.retry\(\) : loadWhop\(\)/);
    // No error-styled state, no "Try again", no reload from the component.
    expect(component).not.toMatch(/callout-warning|role="alert"|setFailed|labels\.retry|loadFailed\b/);
    expect(component).not.toMatch(/window\.location/);
    // Spinner only while a tap is loading the form.
    expect(component).toMatch(/\{opening \? <span className="whop-embed-spinner/);
  });

  it("has a 'Continue to pay' label in every language and no 'Try again' key", () => {
    for (const dictionary of Object.values(dictionaries) as Array<Record<string, string>>) {
      expect(dictionary["payment.continueToPay"]).toBeTruthy();
      expect(dictionary["payment.embedBlockedHint"]).toBeTruthy();
      expect(Object.keys(dictionary)).not.toContain("payment.embedRetry");
      expect(Object.keys(dictionary)).not.toContain("payment.embedLoadFailed");
    }
  });

  it("allows Whop's own domains in frame/script/connect on checkout only", () => {
    const csp = buildContentSecurityPolicy({ nonce: "abc", whopElements: "production" });
    for (const directive of ["frame-src", "script-src", "connect-src"]) {
      const value = csp.split("; ").find((part) => part.startsWith(`${directive} `)) ?? "";
      expect(value).toContain("https://whop.com");
      expect(value).toContain("https://*.whop.com");
    }
    const elsewhere = buildContentSecurityPolicy({ nonce: "abc" });
    expect(elsewhere).toContain("frame-src 'none'");
    expect(elsewhere).not.toContain("whop.com");
  });

  it("lets Google Pay and Apple Pay load inside the live payment form", () => {
    const csp = buildContentSecurityPolicy({ nonce: "abc", whopElements: "production" });
    expect(csp).toContain("https://pay.google.com");
    expect(csp).toContain("https://applepay.cdn-apple.com");
    expect(csp).toContain("frame-src https://cdn.whop.com");
    expect(csp).toContain("https://www.paypalobjects.com");
    expect(csp).toContain("font-src 'self' https://applepay.cdn-apple.com");
    // Other pages keep fonts first-party only.
    expect(buildContentSecurityPolicy({ nonce: "abc" })).toContain("font-src 'self';");
  });
});
