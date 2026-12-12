/**
 * Google Play checkout in the Android app needs the Payment Request API:
 * Chrome refuses `getDigitalGoodsService()` and `PaymentRequest` under
 * `Permissions-Policy: payment=()`. Only the plan pages and the cart get
 * `payment=(self)`; the checkout funnel keeps its own policy and every other
 * page keeps `payment=()`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import nextConfig from "../next.config";
import {
  CHECKOUT_PAYMENT_PERMISSIONS_POLICY,
  PLAY_CHECKOUT_PAGE_SOURCES,
  PLAY_CHECKOUT_PERMISSIONS_POLICY,
} from "@/lib/security-headers";
import { PLAY_CHECKOUT_RELOAD_KEY, shouldReloadForPlayCheckout } from "@/lib/android-app";

const SITE_POLICY = "camera=(), microphone=(), geolocation=(), payment=()";

/** The Permissions-Policy a page gets: like Next, every matching rule applies and the last one wins. */
async function policyForPath(pathname: string): Promise<string | undefined> {
  const rules = await nextConfig.headers!();
  let value: string | undefined;
  for (const rule of rules) {
    if (!getPathMatch(rule.source, { strict: true, removeUnnamedParams: true })(pathname)) continue;
    for (const header of rule.headers) if (header.key === "Permissions-Policy") value = header.value;
  }
  return value;
}

describe("Permissions-Policy: payment=(self) only where Google Play checkout runs", () => {
  it("allows the Payment Request API for our own origin only, with the other features still off", () => {
    expect(PLAY_CHECKOUT_PERMISSIONS_POLICY).toBe("camera=(), microphone=(), geolocation=(), payment=(self)");
    expect(PLAY_CHECKOUT_PERMISSIONS_POLICY).not.toMatch(/https?:|\*/);
  });

  it("lists exactly the plan pages and the cart, in the four languages", () => {
    expect([...PLAY_CHECKOUT_PAGE_SOURCES]).toEqual([
      "/plans/:slug",
      "/:locale(fr|es|ar)/plans/:slug",
      "/cart",
      "/:locale(fr|es|ar)/cart",
    ]);
  });

  it.each([
    "/plans/esim-fr-1-7",
    "/fr/plans/esim-fr-1-7",
    "/es/plans/esim-fr-1-7",
    "/ar/plans/esim-fr-1-7",
    "/plans/esim-af-1-7",
    "/cart",
    "/fr/cart",
    "/es/cart",
    "/ar/cart",
  ])("%s gets payment=(self)", async (pathname) => {
    expect(await policyForPath(pathname)).toBe(PLAY_CHECKOUT_PERMISSIONS_POLICY);
  });

  it.each(["/checkout", "/fr/checkout", "/checkout/pay/order_123", "/ar/checkout/pay/order_123"])(
    "%s keeps the checkout funnel policy (unchanged)",
    async (pathname) => {
      expect(await policyForPath(pathname)).toBe(CHECKOUT_PAYMENT_PERMISSIONS_POLICY);
    },
  );

  it.each([
    "/",
    "/fr",
    "/es",
    "/ar",
    "/plans",
    "/fr/plans",
    "/plans/esim-fr-1-7/extra",
    "/destinations",
    "/destinations/france",
    "/ar/destinations/france",
    "/regions/europe",
    "/guides/install-android",
    "/blog",
    "/compatibility",
    "/contact",
    "/legal/payments",
    "/fr/legal/terms",
    "/delete-account",
    "/login",
    "/portal",
    "/portal/esims",
    "/checkout/success",
    "/cart/extra",
    "/carts",
    "/de/cart",
    "/api/play-billing/verify",
    "/api/webhooks/whop",
  ])("%s keeps payment=()", async (pathname) => {
    expect(await policyForPath(pathname)).toBe(SITE_POLICY);
  });

  it("keeps the site-wide rule first and the checkout funnel rules last", async () => {
    const rules = await nextConfig.headers!();
    const sources = rules.map((rule) => rule.source);
    expect(sources[0]).toBe("/(.*)");
    const firstPlay = sources.indexOf("/plans/:slug");
    const firstCheckout = sources.indexOf("/checkout");
    expect(firstPlay).toBeGreaterThan(0);
    expect(firstCheckout).toBeGreaterThan(firstPlay);
  });
});

describe("one reload when a plan page was opened under another page's payment=()", () => {
  function memoryStorage() {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  }
  const notAllowed = Object.assign(new Error("Payment permissions policy not granted"), { name: "NotAllowedError" });

  it("reloads once for Chrome's NotAllowedError, never twice for the same page", () => {
    const storage = memoryStorage();
    expect(shouldReloadForPlayCheckout(notAllowed, storage, "/plans/esim-fr-1-7")).toBe(true);
    expect(storage.data.get(PLAY_CHECKOUT_RELOAD_KEY)).toBe("/plans/esim-fr-1-7");
    expect(shouldReloadForPlayCheckout(notAllowed, storage, "/plans/esim-fr-1-7")).toBe(false);
    expect(shouldReloadForPlayCheckout(notAllowed, storage, "/fr/plans/esim-fr-3-30")).toBe(true);
  });

  it("never reloads for other errors or when storage cannot be used", () => {
    const storage = memoryStorage();
    expect(shouldReloadForPlayCheckout(new TypeError("x"), storage, "/plans/a")).toBe(false);
    expect(shouldReloadForPlayCheckout(Object.assign(new Error("x"), { name: "AbortError" }), storage, "/plans/a")).toBe(false);
    expect(shouldReloadForPlayCheckout(null, storage, "/plans/a")).toBe(false);
    expect(shouldReloadForPlayCheckout("NotAllowedError", storage, "/plans/a")).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
    };
    expect(shouldReloadForPlayCheckout(notAllowed, broken, "/plans/a")).toBe(false);
  });

  it("is wired into the Play buy button: reload on refusal, guard cleared once Play answers", () => {
    const component = readFileSync(path.join(process.cwd(), "components/play-billing-buy.tsx"), "utf8");
    const start = component.indexOf("export function PlayBillingBuy");
    const body = component.slice(start, component.indexOf("async function buy()", start));
    expect(body).toContain("shouldReloadForPlayCheckout(error, window.sessionStorage, window.location.pathname)");
    expect(body).toContain("window.location.reload()");
    expect(body).toContain("window.sessionStorage.removeItem(PLAY_CHECKOUT_RELOAD_KEY)");
    // The reload happens only after the app checks at the top of the effect.
    expect(body.indexOf("isAndroidAppSession()")).toBeLessThan(body.indexOf("window.location.reload()"));
  });
});
