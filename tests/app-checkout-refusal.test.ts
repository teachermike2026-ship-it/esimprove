/**
 * Defence in depth, server side: createCheckoutAction refuses to start a Whop
 * card or crypto payment when the request says it came from the app, and a
 * normal Chrome visitor's checkout (card and crypto) works exactly as before.
 * Mocks only: no database, no payment provider, no network.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  createCheckout: [] as Array<{ paymentMethod: string }>,
  getDb: 0,
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/db/client", () => ({
  getDb: async () => {
    calls.getDb += 1;
    return {};
  },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRequestRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/cart-session", () => ({ readCartToken: async () => "cart-token" }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => null }));
vi.mock("@/lib/consents", () => ({ recordConsent: async () => undefined }));
vi.mock("@/lib/consent", () => ({ recordConsentEvent: async () => undefined }));
vi.mock("@/lib/guest-orders", () => ({ rememberGuestOrder: async () => undefined }));
vi.mock("@/lib/config", () => ({ onlineCheckoutAvailable: () => true, paymentProviderKey: () => "whop" }));
vi.mock("@/lib/checkout", () => ({
  CheckoutError: class extends Error {},
  createCheckout: async (_db: unknown, input: { paymentMethod: string }) => {
    calls.createCheckout.push({ paymentMethod: input.paymentMethod });
    return {
      redirectUrl: `/checkout/${input.paymentMethod === "crypto" ? "crypto" : "pay"}/p1`,
      orderId: "o1",
      orderNumber: "ESP-1",
      accessToken: "t",
    };
  },
}));

import { createCheckoutAction } from "@/app/checkout/actions";
import { LEGAL_DOCUMENT_VERSION } from "@/lib/legal-profile";
import { APP_CONTEXT_FIELDS } from "@/lib/android-app";

function form(method: "card" | "crypto", signals: { playCheckout?: boolean; appSession?: boolean } = {}) {
  const data = new FormData();
  data.set("previewOnly", "0");
  data.set("terms", "on");
  data.set("immediateSupply", "yes");
  data.set("termsVersion", LEGAL_DOCUMENT_VERSION);
  data.set("idempotencyKey", "idem-key-1234567890");
  data.set("paymentMethod", method);
  // What AppPaymentContextFields sends: empty in a normal browser.
  data.set(APP_CONTEXT_FIELDS.playCheckout, signals.playCheckout ? "1" : "");
  data.set(APP_CONTEXT_FIELDS.appSession, signals.appSession ? "1" : "");
  return data;
}

const REFUSED = "This payment method is not available here. No order was created and no payment was taken.";
const savedMode = process.env.ANDROID_APP_PURCHASE_MODE;

beforeEach(() => {
  calls.createCheckout.length = 0;
  calls.getDb = 0;
});
afterEach(() => {
  if (savedMode === undefined) delete process.env.ANDROID_APP_PURCHASE_MODE;
  else process.env.ANDROID_APP_PURCHASE_MODE = savedMode;
});

describe.each(["play_billing", "website_only", "whop_only", "in_app"])("mode %s", (mode) => {
  beforeEach(() => {
    process.env.ANDROID_APP_PURCHASE_MODE = mode;
  });

  it.each(["card", "crypto"] as const)("a normal Chrome visitor can still start a %s payment", async (method) => {
    await expect(createCheckoutAction({}, form(method))).rejects.toThrow(
      `REDIRECT:/checkout/${method === "crypto" ? "crypto" : "pay"}/p1`,
    );
    expect(calls.createCheckout).toEqual([{ paymentMethod: method }]);
  });
});

describe("requests from the app", () => {
  it.each([
    ["play_billing", "card"],
    ["play_billing", "crypto"],
    ["website_only", "card"],
    ["website_only", "crypto"],
    ["whop_only", "crypto"],
  ] as const)("%s: %s is refused when Google Play checkout was available, before anything is created", async (mode, method) => {
    process.env.ANDROID_APP_PURCHASE_MODE = mode;
    await expect(createCheckoutAction({}, form(method, { playCheckout: true }))).resolves.toEqual({ error: REFUSED });
    expect(calls.createCheckout).toEqual([]);
    expect(calls.getDb).toBe(0);
  });

  it("the app flag alone is refused too", async () => {
    process.env.ANDROID_APP_PURCHASE_MODE = "play_billing";
    await expect(createCheckoutAction({}, form("card", { appSession: true }))).resolves.toEqual({ error: REFUSED });
    expect(calls.createCheckout).toEqual([]);
  });

  it("whop_only keeps Whop card in the app (prepared mode), and in_app ignores the signals", async () => {
    process.env.ANDROID_APP_PURCHASE_MODE = "whop_only";
    await expect(createCheckoutAction({}, form("card", { playCheckout: true }))).rejects.toThrow("REDIRECT:/checkout/pay/p1");
    process.env.ANDROID_APP_PURCHASE_MODE = "in_app";
    await expect(createCheckoutAction({}, form("crypto", { playCheckout: true, appSession: true }))).rejects.toThrow(
      "REDIRECT:/checkout/crypto/p1",
    );
  });

  it("an invalid method from the app is refused too (treated as card)", async () => {
    process.env.ANDROID_APP_PURCHASE_MODE = "play_billing";
    const data = form("card", { playCheckout: true });
    data.set("paymentMethod", "something-else");
    await expect(createCheckoutAction({}, data)).resolves.toEqual({ error: REFUSED });
  });
});
