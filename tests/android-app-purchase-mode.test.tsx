/**
 * Android app purchase modes (ANDROID_APP_PURCHASE_MODE): website_only
 * (consumption-only app) and the prepared, disabled whop_only. Mocks only: no
 * network, no database, no payment provider. Browser behaviour is checked by
 * running the real boot script in a sandbox with and without the app signals.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const pathnameRef = { current: "/" };
vi.mock("next/navigation", () => ({ usePathname: () => pathnameRef.current }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

import {
  ANDROID_APP_STORAGE_KEY,
  androidAppBootScript,
  androidPurchaseMode,
  appGateView,
  isAppBlockedPath,
  type AndroidPurchaseMode,
} from "@/lib/android-app";
import { AppPurchaseGate, AppPurchaseNotice } from "@/components/android-app-context";
import { I18nProvider } from "@/components/i18n-provider";
import { getDictionary } from "@/lib/i18n/dictionaries";
import CheckoutLayout from "@/app/checkout/layout";
import CartLayout from "@/app/cart/layout";

const LOCALES = [
  { locale: "en", prefix: "", dir: "ltr" },
  { locale: "es", prefix: "/es", dir: "ltr" },
  { locale: "fr", prefix: "/fr", dir: "ltr" },
  { locale: "ar", prefix: "/ar", dir: "rtl" },
] as const;

const PURCHASE_PATHS = ["/cart", "/checkout", "/checkout/pay/pay_123", "/checkout/crypto/cp_123"];
const OPEN_PATHS = ["/", "/plans", "/plans/france-5gb", "/portal", "/orders", "/checkout/success", "/delete-account"];

function renderWithI18n(locale: (typeof LOCALES)[number], node: ReactNode): string {
  return renderToStaticMarkup(
    <I18nProvider locale={locale.locale} dir={locale.dir} dictionary={getDictionary(locale.locale)}>
      {node}
    </I18nProvider>,
  );
}

describe("ANDROID_APP_PURCHASE_MODE", () => {
  it("recognises website_only and the prepared whop_only, defaulting to in_app", () => {
    expect(androidPurchaseMode({})).toBe("in_app");
    expect(androidPurchaseMode({ ANDROID_APP_PURCHASE_MODE: "website_only" })).toBe("website_only");
    expect(androidPurchaseMode({ ANDROID_APP_PURCHASE_MODE: " WHOP_ONLY " })).toBe("whop_only");
    expect(androidPurchaseMode({ ANDROID_APP_PURCHASE_MODE: "play_billing" })).toBe("play_billing");
  });

  it("is not enabled by any committed configuration", () => {
    for (const file of ["netlify.toml", ".env.example"]) {
      let text = "";
      try {
        text = readFileSync(path.join(process.cwd(), file), "utf8");
      } catch {
        continue;
      }
      expect(text).not.toMatch(/ANDROID_APP_PURCHASE_MODE\s*=\s*["']?whop_only/i);
    }
  });
});

describe("blocked paths in every language", () => {
  for (const { prefix } of LOCALES) {
    it(`website_only blocks cart, checkout and payment pages (${prefix || "/"})`, () => {
      for (const p of PURCHASE_PATHS) expect(isAppBlockedPath("website_only", `${prefix}${p}`)).toBe(true);
      for (const p of OPEN_PATHS) expect(isAppBlockedPath("website_only", `${prefix}${p}`)).toBe(false);
    });

    it(`whop_only blocks only USDT pages (${prefix || "/"})`, () => {
      expect(isAppBlockedPath("whop_only", `${prefix}/checkout/crypto/cp_123`)).toBe(true);
      for (const p of ["/cart", "/checkout", "/checkout/pay/pay_123", ...OPEN_PATHS]) {
        expect(isAppBlockedPath("whop_only", `${prefix}${p}`)).toBe(false);
      }
    });

    it(`in_app blocks nothing (${prefix || "/"})`, () => {
      for (const p of [...PURCHASE_PATHS, ...OPEN_PATHS]) expect(isAppBlockedPath("in_app", `${prefix}${p}`)).toBe(false);
    });
  }

  it("treats trailing slashes like the canonical path", () => {
    expect(isAppBlockedPath("website_only", "/checkout/")).toBe(true);
    expect(isAppBlockedPath("website_only", "/es/cart/")).toBe(true);
  });
});

describe("gate view", () => {
  it("never shows the notice outside the app and never shows content in it", () => {
    expect(appGateView("website_only", "/checkout", null)).toBe("guarded");
    expect(appGateView("website_only", "/checkout", false)).toBe("guarded");
    expect(appGateView("website_only", "/checkout", true)).toBe("notice");
    expect(appGateView("website_only", "/portal", true)).toBe("content");
    expect(appGateView("in_app", "/checkout", true)).toBe("content");
    expect(appGateView("whop_only", "/checkout", true)).toBe("content");
    expect(appGateView("whop_only", "/checkout/crypto/x", true)).toBe("notice");
  });
});

type Sandbox = {
  attributes: Record<string, string>;
  storage: Map<string, string>;
  setItemCalls: number;
};

function runBootScript(mode: AndroidPurchaseMode, opts: { search?: string; referrer?: string; flagged?: boolean }): Sandbox {
  const attributes: Record<string, string> = {};
  const storage = new Map<string, string>();
  if (opts.flagged) storage.set(ANDROID_APP_STORAGE_KEY, "1");
  const box: Sandbox = { attributes, storage, setItemCalls: 0 };
  const context = {
    URLSearchParams,
    location: { search: opts.search ?? "" },
    document: {
      referrer: opts.referrer ?? "",
      documentElement: { setAttribute: (k: string, v: string) => void (attributes[k] = v) },
    },
    window: {
      sessionStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => {
          box.setItemCalls += 1;
          storage.set(k, v);
        },
      },
    },
  };
  vm.runInNewContext(androidAppBootScript(mode), context);
  return box;
}

describe("boot script (runs before first paint)", () => {
  it("does nothing in a normal browser, in every mode", () => {
    for (const mode of ["in_app", "website_only", "whop_only"] as const) {
      const box = runBootScript(mode, { search: "?utm_source=x", referrer: "https://www.google.com/" });
      expect(box.attributes).toEqual({});
      expect(box.setItemCalls).toBe(0);
    }
  });

  it("marks the app tab from the start URL, the referrer or the stored flag", () => {
    expect(runBootScript("website_only", { search: "?source=android-app" }).attributes).toEqual({
      "data-android-app": "1",
      "data-app-purchase": "website_only",
    });
    expect(
      runBootScript("website_only", { referrer: "android-app://esimprove.app/" }).attributes["data-app-purchase"],
    ).toBe("website_only");
    expect(runBootScript("whop_only", { flagged: true }).attributes["data-app-purchase"]).toBe("whop_only");
  });

  it("does not trust another app's referrer", () => {
    expect(runBootScript("website_only", { referrer: "android-app://com.example.other/" }).attributes).toEqual({});
  });

  it("in the default mode only records the app context, without purchase restrictions", () => {
    expect(runBootScript("in_app", { search: "?source=android-app" }).attributes).toEqual({ "data-android-app": "1" });
  });

  it("sets no cookie (a TWA shares Chrome's cookies with normal tabs)", () => {
    expect(androidAppBootScript("website_only")).not.toMatch(/cookie/i);
  });
});

describe("cart and checkout layouts", () => {
  const saved = process.env.ANDROID_APP_PURCHASE_MODE;
  afterEach(() => {
    if (saved === undefined) delete process.env.ANDROID_APP_PURCHASE_MODE;
    else process.env.ANDROID_APP_PURCHASE_MODE = saved;
  });

  it("render the page unchanged in the default mode (normal browser and app)", () => {
    delete process.env.ANDROID_APP_PURCHASE_MODE;
    const child = createElement("p", null, "checkout form");
    expect(CartLayout({ children: child })).toBe(child);
    const checkout = CheckoutLayout({ children: child }) as { props: { children: ReactNode[] } };
    expect(checkout.props.children).toContain(child);
  });

  it("wrap the page in the gate when a restricted mode is set", () => {
    for (const mode of ["website_only", "whop_only"] as const) {
      process.env.ANDROID_APP_PURCHASE_MODE = mode;
      const child = createElement("p", null, "checkout form");
      const cart = CartLayout({ children: child }) as { type: unknown; props: { mode: string } };
      expect(cart.type).toBe(AppPurchaseGate);
      expect(cart.props.mode).toBe(mode);
    }
  });

  it("server-render the full page for browsers, marked so the app hides it before paint", () => {
    pathnameRef.current = "/checkout";
    const html = renderWithI18n(
      LOCALES[0],
      <AppPurchaseGate mode="website_only">
        <form id="pay">pay</form>
      </AppPurchaseGate>,
    );
    expect(html).toContain('id="pay"');
    expect(html).toContain("data-app-purchase-guard");
  });

  it("leave pages that are not purchase pages untouched", () => {
    pathnameRef.current = "/checkout/success";
    const html = renderWithI18n(
      LOCALES[0],
      <AppPurchaseGate mode="website_only">
        <p>order ready</p>
      </AppPurchaseGate>,
    );
    expect(html).toBe("<p>order ready</p>");
  });
});

describe("neutral notice in every language", () => {
  const forbidden = /https?:|www\.|\.com|whop|usdt|crypto|card|google pay|apple pay|website|site web|sitio web|الموقع|paypal/i;

  for (const locale of LOCALES) {
    it(`${locale.locale}: says purchases are unavailable, with no payment link or steering text`, () => {
      for (const mode of ["website_only", "whop_only"] as const) {
        const html = renderWithI18n(locale, <AppPurchaseNotice mode={mode} />);
        const text = html.replace(/<[^>]+>/g, " ");
        expect(text.trim().length).toBeGreaterThan(20);
        expect(text).not.toMatch(forbidden);
        const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
        expect(hrefs.length).toBeGreaterThan(0);
        for (const href of hrefs) {
          expect(href).toMatch(/^\/(?:(?:es|fr|ar)\/)?(?:portal|orders)$/);
        }
      }
    });
  }

  it("has every new string translated in all four languages", () => {
    const en = getDictionary("en");
    const keys = Object.keys(en).filter((k) => k.startsWith("appPurchase.") || k.startsWith("appHub."));
    // 5 appPurchase strings + appHub.findOrder (the hub itself was removed; the notice keeps that label).
    expect(keys.length).toBeGreaterThanOrEqual(6);
    for (const { locale } of LOCALES.slice(1)) {
      const dict = getDictionary(locale);
      for (const key of keys) {
        const value = dict[key as keyof typeof dict];
        expect(value, `${locale} ${key}`).toBeTruthy();
        expect(value, `${locale} ${key} must be translated`).not.toBe(en[key as keyof typeof en]);
      }
    }
  });
});

describe("app-only CSS", () => {
  const css = readFileSync(path.join(process.cwd(), "app/android-app.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  it("scopes every hiding rule to the app attribute, so the website is unaffected", () => {
    const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, selectors, body] of rules) {
      for (const selector of selectors.split(",").map((s) => s.trim())) {
        if (/display:\s*none/.test(body)) {
          expect(selector, selector).toMatch(/^html\[data-app-purchase="(?:website_only|whop_only)"\] /);
        } else {
          // Non-hiding rules (the app wording swap) must be scoped to the app attribute too.
          expect(selector, selector).toMatch(/^html\[data-app-purchase="website_only"\] /);
        }
      }
    }
  });

  it("covers the purchase controls the storefront actually renders", () => {
    const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");
    // Add-to-cart forms on plan cards and plan pages.
    expect(source("components/plan-card.tsx")).toContain("data-analytics-cart-add");
    expect(source("app/plans/[slug]/page.tsx")).toContain("data-analytics-cart-add");
    expect(css).toContain("form[data-analytics-cart-add]");
    // Header cart icon and mobile cart link.
    expect(source("components/site-header.tsx")).toContain('className="es-cart"');
    expect(css).toContain(".es-cart");
    expect(css).toContain('a[href$="/cart"]');
    // Checkout and payment links, but never the order confirmation.
    expect(css).toContain('a[href*="/checkout"]:not([href*="/checkout/success"])');
    // USDT option in checkout and the home page payment-methods line.
    expect(source("components/checkout-form.tsx")).toMatch(/htmlFor="payment-method-crypto"\s+data-app-usdt-ui/);
    expect(source("app/page.tsx")).toContain("<PaymentBar />");
    expect(source("components/home/payment-bar.tsx")).toMatch(/<span data-app-usdt-ui=""> · Crypto/);
    expect(css).toMatch(/whop_only"\] \[data-app-usdt-ui\]/);
  });
});
