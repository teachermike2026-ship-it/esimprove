/**
 * Guest checkout CAPTCHA (Cloudflare Turnstile) and robot checks. Mocks only:
 * no database, no payment provider, no call to Cloudflare.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ orders: 0, user: null as null | { id: string; email: string; name: string }, agent: "" }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(mock.agent ? { "user-agent": mock.agent } : {}) }));
vi.mock("@/lib/db/client", () => ({ getDb: async () => ({}) }));
vi.mock("@/lib/rate-limit", () => ({ checkRequestRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/cart-session", () => ({ readCartToken: async () => "cart-token" }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => mock.user }));
vi.mock("@/lib/consents", () => ({ recordConsent: async () => undefined }));
vi.mock("@/lib/consent", () => ({ recordConsentEvent: async () => undefined }));
vi.mock("@/lib/guest-orders", () => ({ rememberGuestOrder: async () => undefined }));
vi.mock("@/lib/config", () => ({ onlineCheckoutAvailable: () => true, paymentProviderKey: () => "whop" }));
vi.mock("@/lib/checkout", () => ({
  CheckoutError: class extends Error {},
  createCheckout: async () => {
    mock.orders += 1;
    return { redirectUrl: "/checkout/pay/p1", orderId: "o1", orderNumber: "ES-1", accessToken: "t" };
  },
}));

import { createCheckoutAction } from "@/app/checkout/actions";
import { BOT_CHECK_FIELDS, MIN_FORM_MS, robotSign } from "@/lib/bot-check";
import { captchaSiteKey, TURNSTILE_ORIGIN, verifyCaptcha } from "@/lib/captcha";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { locales } from "@/lib/i18n/config";
import { legalDoc } from "@/lib/legal-content";
import { LEGAL_DOCUMENT_VERSION } from "@/lib/legal-profile";
import { buildContentSecurityPolicy } from "@/lib/security-headers";

// Made-up keys in the right format.
const env = { TURNSTILE_SITE_KEY: "site-key-for-tests-0001", TURNSTILE_SECRET_KEY: "secret-key-for-tests-0001" };
const PHONE = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const answer = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status })) as unknown as typeof fetch;

function form(extra: Record<string, string> = {}) {
  const data = new FormData();
  const fields = {
    previewOnly: "0", terms: "on", immediateSupply: "yes", termsVersion: LEGAL_DOCUMENT_VERSION,
    idempotencyKey: "idem-key-1234567890", paymentMethod: "card", ...extra,
  };
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}
const submit = (extra?: Record<string, string>) =>
  createCheckoutAction({}, form(extra)).catch((error: Error) => ({ error: error.message }));

beforeEach(() => {
  Object.assign(mock, { orders: 0, user: null, agent: PHONE });
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("robot checks", () => {
  it("spots the trap field, a controlled browser, a robot name and a too fast form", () => {
    const now = 1_000_000;
    const sign = (fields: Record<string, string>, agent: string | null = PHONE) => robotSign(form(fields), agent, now);
    expect(sign({ [BOT_CHECK_FIELDS.trap]: "http://spam" })).toBe("trap");
    expect(sign({ [BOT_CHECK_FIELDS.automated]: "1" })).toBe("automated");
    expect(sign({}, "python-requests/2.32")).toBe("user_agent");
    expect(sign({}, "Mozilla/5.0 HeadlessChrome/131.0")).toBe("user_agent");
    expect(sign({ [BOT_CHECK_FIELDS.shownAt]: String(now - MIN_FORM_MS + 1) })).toBe("too_fast");
  });

  it("lets normal visitors through, also when a signal is missing", () => {
    expect(robotSign(form({ [BOT_CHECK_FIELDS.shownAt]: "1000" }), PHONE, 9_000)).toBeNull();
    expect(robotSign(form(), null)).toBeNull();
    for (const agent of [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
      "Mozilla/5.0 (Linux; Android 12; CUBOT NOTE 50) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36",
    ]) {
      expect(robotSign(form(), agent), agent).toBeNull();
    }
  });
});

describe("CAPTCHA check", () => {
  it("is off until both keys are set", async () => {
    expect(captchaSiteKey({})).toBe("");
    expect(captchaSiteKey({ TURNSTILE_SITE_KEY: env.TURNSTILE_SITE_KEY })).toBe("");
    expect(captchaSiteKey(env)).toBe(env.TURNSTILE_SITE_KEY);
    const fetchImpl = answer({ success: false });
    expect(await verifyCaptcha("", { env: {}, fetchImpl })).toBe(true);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("accepts a good answer and refuses a missing, wrong or reused one", async () => {
    expect(await verifyCaptcha("token", { env, fetchImpl: answer({ success: true }) })).toBe(true);
    expect(await verifyCaptcha("", { env, fetchImpl: answer({ success: true }) })).toBe(false);
    for (const code of ["invalid-input-response", "timeout-or-duplicate"]) {
      expect(await verifyCaptcha("token", { env, fetchImpl: answer({ success: false, "error-codes": [code] }) })).toBe(false);
    }
  });

  it("never stops sales when Cloudflare is down or our key is wrong, and never logs the key", async () => {
    const down = vi.fn(async () => Promise.reject(new TypeError("down"))) as unknown as typeof fetch;
    expect(await verifyCaptcha("token", { env, fetchImpl: down })).toBe(true);
    expect(await verifyCaptcha("token", { env, fetchImpl: answer({ success: false, "error-codes": ["invalid-input-secret"] }) })).toBe(true);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(env.TURNSTILE_SECRET_KEY);
  });
});

describe("guest checkout", () => {
  it("works as before while the CAPTCHA is off", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    expect((await submit()).error).toBe("REDIRECT:/checkout/pay/p1");
    expect(mock.orders).toBe(1);
  });

  it("refuses a robot before an order exists", async () => {
    expect((await submit({ [BOT_CHECK_FIELDS.trap]: "x" })).error).toBe(dictionaries.en["checkout.robotRefused"]);
    expect(mock.orders).toBe(0);
  });

  it("needs the CAPTCHA when it is on; a signed-in customer does not", async () => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    vi.stubGlobal("fetch", answer({ success: true }));
    expect((await submit()).error).toBe(dictionaries.en["checkout.captchaRequired"]);
    expect(mock.orders).toBe(0);
    expect((await submit({ [BOT_CHECK_FIELDS.captcha]: "token" })).error).toBe("REDIRECT:/checkout/pay/p1");
    mock.user = { id: "u1", email: "a@example.test", name: "A" };
    expect((await submit()).error).toBe("REDIRECT:/checkout/pay/p1");
    expect(mock.orders).toBe(2);
  });
});

describe("page rules and texts", () => {
  it("hides the trap field without moving it off-screen (that scrolls Arabic pages sideways)", () => {
    const rule = /\.honeypot \{([^}]*)\}/.exec(readFileSync("app/globals.css", "utf8"))?.[1] ?? "";
    expect(rule).toContain("clip-path: inset(50%)");
    expect(rule).not.toMatch(/left|right|inset-inline/);
  });

  it("allows Cloudflare only when the CAPTCHA is on", () => {
    expect(buildContentSecurityPolicy({ nonce: "a" })).not.toContain(TURNSTILE_ORIGIN);
    const parts = buildContentSecurityPolicy({ nonce: "a", captcha: true }).split("; ").filter((part) => part.includes(TURNSTILE_ORIGIN));
    expect(parts.map((part) => part.split(" ")[0])).toEqual(["script-src", "frame-src"]);
  });

  it("is translated, and the privacy policy names Cloudflare only when it is on", () => {
    for (const locale of locales) {
      for (const key of ["checkout.captchaRequired", "checkout.captchaUnavailable", "checkout.robotRefused"] as const) {
        expect(dictionaries[locale][key], `${locale} ${key}`).toBeTruthy();
        if (locale !== "en") expect(dictionaries[locale][key]).not.toBe(dictionaries.en[key]);
      }
      const policy = (on: boolean) =>
        JSON.stringify(legalDoc(locale, "privacy", { email: "x@example.test", ga4Configured: false, captchaConfigured: on }));
      expect(policy(true)).toContain("Cloudflare (Turnstile)");
      expect(policy(false)).not.toContain("Cloudflare (Turnstile)");
    }
  });
});
