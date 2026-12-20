/** Android app: fast start (plan list kept and asked for early), calm Profile, no outside analytics. */
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currencyLabel } from "@/components/app-play-currency";
import { APP_SHOP_MAX_AGE_MS, APP_SHOP_STORE_KEY, appShopEarlyLoadScript } from "@/lib/app-shop-data";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { locales } from "@/lib/i18n/config";
import { APP_BAR_COLORS, appBarBootScript } from "@/lib/theme";

const source = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const list = [{ slug: "france", name: "France" }];
const answer = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

describe("the plan list", () => {
  const kept = new Map<string, string>();
  const fetchMock = vi.fn();
  const win: Record<string, unknown> = {};

  beforeEach(() => {
    vi.resetModules();
    kept.clear();
    fetchMock.mockReset().mockImplementation(async () => answer({ destinations: list }));
    for (const key of Object.keys(win)) delete win[key];
    win.localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    vi.stubGlobal("window", win);
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is kept for the next time the app opens", async () => {
    await (await import("@/lib/app-shop-data")).loadShop("en");
    vi.resetModules(); // The app was closed: only the phone's storage is left.
    const again = await import("@/lib/app-shop-data");
    expect(again.storedShop("en")).toEqual(list);
    expect(again.storedShop("fr")).toBeNull();
  });

  it("is not shown after a week", async () => {
    kept.set(APP_SHOP_STORE_KEY, JSON.stringify({ locale: "en", at: Date.now() - APP_SHOP_MAX_AGE_MS - 1, destinations: list }));
    expect((await import("@/lib/app-shop-data")).storedShop("en")).toBeNull();
  });

  it("is asked for once: the start page's request is used", async () => {
    win.__esimproveShop = { locale: "en", response: Promise.resolve(answer({ destinations: list })) };
    const data = await import("@/lib/app-shop-data");
    await expect(data.loadShop("en")).resolves.toEqual(list);
    expect(fetchMock).not.toHaveBeenCalled();
    await data.loadShop("en");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["failed", () => Promise.reject(new TypeError("offline"))],
    ["got an error", () => Promise.resolve(answer({}, false))],
  ])("is asked for again when the early request %s", async (_name, response) => {
    win.__esimproveShop = { locale: "en", response: response() };
    await expect((await import("@/lib/app-shop-data")).loadShop("en")).resolves.toEqual(list);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is asked for early only when the phone has no usable list", () => {
    const run = (stored: string | null) => {
      const calls: string[] = [];
      const window: Record<string, unknown> = {};
      vm.runInNewContext(appShopEarlyLoadScript("en"), {
        window,
        Date,
        JSON,
        localStorage: { getItem: () => stored },
        fetch: (url: string) => (calls.push(url), Promise.resolve()),
      });
      return calls;
    };
    expect(run(null)).toEqual(["/api/app-shop?lang=en"]);
    expect(run("{broken")).toHaveLength(1);
    expect(run(JSON.stringify({ locale: "fr", at: Date.now() }))).toHaveLength(1);
    expect(run(JSON.stringify({ locale: "en", at: Date.now() }))).toEqual([]);
  });
});

describe("Profile", () => {
  const menu = source("components/app-account-menu.tsx");

  it("has no animation row and no second sign-in link", () => {
    expect(menu).not.toContain("intro=1");
    expect(menu).not.toContain('href("/login")');
    for (const locale of locales) expect(Object.keys(dictionaries[locale])).not.toContain("appStore.replay");
  });

  it("shows Google Play's currency, not dollars, when Google Play sells", () => {
    expect(menu).toContain("<AppPlayCurrency");
    expect(currencyLabel("MAD", "en")).toBe("Moroccan Dirham (MAD)");
    expect(currencyLabel("??", "en")).toBe("??");
    const texts = locales.map((locale) => (dictionaries[locale] as Record<string, string>)["appAccount.currencyPlay"]);
    expect(new Set(texts).size).toBe(locales.length);
  });
});

describe("the app loads no outside analytics", () => {
  it("keeps Google Analytics and PostHog on the website", () => {
    const tracker = source("components/analytics-tracker.tsx");
    expect(tracker).toContain("setPostHogConsent(consented && !inApp)");
    expect(tracker).toMatch(/measurementId &&\n\s+!inApp &&/);
  });
});

describe("status bar", () => {
  const run = (attributes: Record<string, string>) => {
    const added: Array<{ name?: string; content?: string }> = [];
    vm.runInNewContext(appBarBootScript(), {
      document: {
        documentElement: { getAttribute: (name: string) => attributes[name] ?? null },
        createElement: () => ({ setAttribute: () => undefined }),
        head: { prepend: (tag: object) => added.push(tag) },
      },
    });
    return added;
  };

  it("has the page's colour in the app and is left alone on the website", () => {
    expect(run({ "data-theme": "dark" })).toEqual([]);
    expect(run({ "data-android-app": "1", "data-theme": "dark" })[0]).toMatchObject({ name: "theme-color", content: APP_BAR_COLORS.dark });
    expect(run({ "data-android-app": "1", "data-theme": "light" })[0].content).toBe(APP_BAR_COLORS.light);
  });

  it("uses the app's real background colours", () => {
    const css = source("app/android-app-ui.css");
    for (const color of Object.values(APP_BAR_COLORS)) expect(css).toContain(`--app-bg: ${color};`);
  });
});
