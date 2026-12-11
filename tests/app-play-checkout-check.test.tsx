/**
 * Defence in depth, page side: Google Play checkout as a second app signal.
 * The real inline script runs in a sandbox, as in android-app-purchase-mode.
 * A normal browser (no Digital Goods API, or one that answers "not
 * available") must be left exactly as the website.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import {
  ANDROID_APP_STORAGE_KEY,
  APP_CHECK_ATTRIBUTE,
  APP_CHECK_EVENT,
  APP_CHECK_TIMEOUT_MS,
  APP_CONTEXT_FIELDS,
  APP_PLAY_CHECKOUT_ATTRIBUTE,
  GOOGLE_PLAY_CHECKOUT_METHOD,
  playCheckoutCheckScript,
  type AndroidPurchaseMode,
} from "@/lib/android-app";
import {
  AppPaymentContextFields,
  readAppPaymentContext,
  readAppSessionAfterCheck,
} from "@/components/android-app-context";

const ROOT = process.cwd();
const source = (file: string) => readFileSync(path.join(ROOT, file), "utf8");

type Dgs = "absent" | "available" | "unavailable" | "silent" | "throws";

type Box = {
  attributes: Record<string, string>;
  storage: Map<string, string>;
  events: string[];
  requested: string[];
  /** Fires the pending timeout (the 5 s fallback). */
  fireTimeout: () => void;
  timeoutMs: number | null;
};

async function runCheck(mode: AndroidPurchaseMode, dgs: Dgs, opts: { flagged?: boolean } = {}): Promise<Box> {
  const attributes: Record<string, string> = {};
  const storage = new Map<string, string>();
  if (opts.flagged) storage.set(ANDROID_APP_STORAGE_KEY, "1");
  let timeout: (() => void) | null = null;
  const box: Box = {
    attributes,
    storage,
    events: [],
    requested: [],
    fireTimeout: () => timeout?.(),
    timeoutMs: null,
  };
  const window: Record<string, unknown> = {
    sessionStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
    },
    dispatchEvent: (event: { type: string }) => {
      box.events.push(event.type);
      return true;
    },
  };
  if (dgs !== "absent") {
    window.getDigitalGoodsService = (method: string) => {
      box.requested.push(method);
      if (dgs === "throws") throw new Error("not supported");
      if (dgs === "available") return Promise.resolve({ getDetails: async () => [] });
      if (dgs === "unavailable") return Promise.reject(new Error("unsupported context"));
      return new Promise(() => {});
    };
  }
  const context = {
    window,
    Promise,
    Event: class {
      constructor(public type: string) {}
    },
    setTimeout: (fn: () => void, ms: number) => {
      timeout = fn;
      box.timeoutMs = ms;
      return 1;
    },
    document: {
      documentElement: {
        setAttribute: (k: string, v: string) => void (attributes[k] = v),
        removeAttribute: (k: string) => void delete attributes[k],
      },
    },
  };
  vm.runInNewContext(playCheckoutCheckScript(mode), context);
  await new Promise((resolve) => setImmediate(resolve));
  return box;
}

describe("Google Play checkout check script", () => {
  it("is not emitted in the default in_app mode, and sets no cookie", () => {
    expect(playCheckoutCheckScript("in_app")).toBe("");
    for (const mode of ["website_only", "play_billing", "whop_only"] as const) {
      const script = playCheckoutCheckScript(mode);
      expect(script).not.toMatch(/cookie|fetch\(|XMLHttpRequest|sendBeacon/i);
      expect(script).toContain(JSON.stringify(GOOGLE_PLAY_CHECKOUT_METHOD));
    }
  });

  describe("normal Chrome visitor (website unaffected)", () => {
    it("browser without the Digital Goods API: returns at once, changes nothing", async () => {
      const box = await runCheck("play_billing", "absent");
      expect(box.attributes).toEqual({});
      expect(box.storage.size).toBe(0);
      expect(box.events).toEqual([]);
      expect(box.timeoutMs).toBeNull();
    });

    it("Google Play checkout not available: no app mode, nothing left hidden", async () => {
      const box = await runCheck("play_billing", "unavailable");
      expect(box.requested).toEqual([GOOGLE_PLAY_CHECKOUT_METHOD]);
      expect(box.attributes).toEqual({});
      expect(box.storage.size).toBe(0);
      expect(box.events).toEqual([APP_CHECK_EVENT]);
    });

    it("the API throws: nothing left hidden, no app mode", async () => {
      const box = await runCheck("play_billing", "throws");
      expect(box.attributes).toEqual({});
      expect(box.storage.size).toBe(0);
    });

    it("no answer: hidden only until the timeout, then the website again", async () => {
      const box = await runCheck("play_billing", "silent");
      expect(box.attributes).toEqual({ [APP_CHECK_ATTRIBUTE]: "pending" });
      expect(box.timeoutMs).toBe(APP_CHECK_TIMEOUT_MS);
      box.fireTimeout();
      expect(box.attributes).toEqual({});
      expect(box.storage.size).toBe(0);
      expect(box.events).toEqual([APP_CHECK_EVENT]);
    });
  });

  describe("the Android app (flag lost)", () => {
    it("Google Play checkout available: app mode is set again (play_billing)", async () => {
      const box = await runCheck("play_billing", "available");
      expect(box.storage.get(ANDROID_APP_STORAGE_KEY)).toBe("1");
      expect(box.attributes).toEqual({
        "data-android-app": "1",
        "data-app-purchase": "website_only",
        "data-app-billing": "play",
        [APP_PLAY_CHECKOUT_ATTRIBUTE]: "1",
      });
      expect(box.events).toEqual([APP_CHECK_EVENT]);
    });

    it("website_only and whop_only get their own purchase attribute", async () => {
      expect((await runCheck("website_only", "available")).attributes["data-app-purchase"]).toBe("website_only");
      expect((await runCheck("whop_only", "available")).attributes["data-app-purchase"]).toBe("whop_only");
    });

    it("an answer after the timeout changes nothing (first answer wins)", async () => {
      const box = await runCheck("play_billing", "silent");
      box.fireTimeout();
      box.fireTimeout();
      expect(box.events).toEqual([APP_CHECK_EVENT]);
    });

    it("a tab already known as the app is not hidden while checking, and still records Google Play checkout", async () => {
      const box = await runCheck("play_billing", "silent", { flagged: true });
      expect(box.attributes[APP_CHECK_ATTRIBUTE]).toBeUndefined();
      const ok = await runCheck("play_billing", "available", { flagged: true });
      expect(ok.attributes[APP_PLAY_CHECKOUT_ATTRIBUTE]).toBe("1");
    });
  });
});

describe("hiding while the check runs (app/android-app-check.css)", () => {
  const css = source("app/android-app-check.css").replace(/\/\*[\s\S]*?\*\//g, "");

  it("scopes every rule to the pending attribute, so other browsers are unaffected", () => {
    const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, selectors] of rules) {
      for (const selector of selectors.split(",").map((s) => s.trim())) {
        expect(selector, selector).toMatch(/^html\[data-app-check="pending"\] /);
      }
    }
  });

  it("hides cart, checkout, card and crypto UI and the guarded checkout pages", () => {
    for (const part of [
      ".es-cart",
      'a[href$="/cart"]',
      'a[href*="/checkout"]:not([href*="/checkout/success"])',
      "form[data-analytics-cart-add]",
      "[data-app-purchase-ui]",
      "[data-app-usdt-ui]",
      "[data-app-purchase-guard]",
    ]) {
      expect(css).toContain(`html[data-app-check="pending"] ${part}`);
    }
    expect(css).toMatch(/display: none !important;/);
  });

  it("is loaded by the root layout, and the script follows the boot script only outside in_app", () => {
    const layout = source("app/layout.tsx");
    expect(layout).toContain('import "./android-app-check.css";');
    expect(layout).toMatch(
      /androidMode !== "in_app" \? \(\s*<script nonce=\{nonce\} dangerouslySetInnerHTML=\{\{ __html: playCheckoutCheckScript\(androidMode\) \}\} \/>/,
    );
    expect(layout.indexOf("androidAppBootScript(androidMode)")).toBeLessThan(
      layout.indexOf("playCheckoutCheckScript(androidMode)"),
    );
  });
});

describe("page components", () => {
  const g = globalThis as Record<string, unknown>;
  const saved = { window: g.window, document: g.document };
  afterEach(() => {
    g.window = saved.window;
    g.document = saved.document;
  });

  function stub(attrs: Record<string, string>, flagged: boolean) {
    g.document = {
      documentElement: {
        hasAttribute: (k: string) => k in attrs,
        getAttribute: (k: string) => attrs[k] ?? null,
      },
    };
    g.window = { sessionStorage: { getItem: (k: string) => (flagged && k === ANDROID_APP_STORAGE_KEY ? "1" : null) } };
  }

  it("the checkout gate waits while the check runs, then follows its answer", () => {
    stub({ [APP_CHECK_ATTRIBUTE]: "pending" }, false);
    expect(readAppSessionAfterCheck()).toBeNull();
    stub({}, false);
    expect(readAppSessionAfterCheck()).toBe(false);
    stub({ [APP_PLAY_CHECKOUT_ATTRIBUTE]: "1" }, true);
    expect(readAppSessionAfterCheck()).toBe(true);
  });

  it("the gate listens for the check's answer", () => {
    const component = source("components/android-app-context.tsx");
    expect(component).toContain("window.addEventListener(APP_CHECK_EVENT, read);");
    expect(component).toContain("const value = readAppSessionAfterCheck();");
  });

  it("checkout form fields: empty for a Chrome visitor, set inside the app", () => {
    stub({}, false);
    expect(readAppPaymentContext()).toEqual({ playCheckout: false, appSession: false });
    stub({ [APP_PLAY_CHECKOUT_ATTRIBUTE]: "1" }, true);
    expect(readAppPaymentContext()).toEqual({ playCheckout: true, appSession: true });

    // First render (server and before the check): both fields empty.
    const html = renderToStaticMarkup(createElement(AppPaymentContextFields));
    expect(html).toContain(`name="${APP_CONTEXT_FIELDS.playCheckout}" value=""`);
    expect(html).toContain(`name="${APP_CONTEXT_FIELDS.appSession}" value=""`);
    expect(source("components/checkout-form.tsx")).toMatch(
      /<input type="hidden" name="paymentMethod" value=\{method\} \/>\s*<AppPaymentContextFields \/>/,
    );
  });
});
