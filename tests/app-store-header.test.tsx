/** Android app: the Store's header (globe, filters), help sheets and dollar prices. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StoreGlobe } from "@/components/app-shop/store-globe";
import { helpTexts, PHONE_BRANDS, PHONE_SUPPORT } from "@/lib/app-store-help-texts";
import type { AppShopDestination, AppShopPlan } from "@/lib/app-shop-types";
import { filterShop, NO_FILTER, planGigabytes } from "@/lib/app-store-filter";
import { fromPrice, planPrice } from "@/lib/app-store-view";
import { locales } from "@/lib/i18n/config";
import { dictionaries } from "@/lib/i18n/dictionaries";
import catalogue from "@/lib/play-billing/play-catalogue.json";
import { playUsdCents, withPlayUsd } from "@/lib/play-billing/usd-prices";

const source = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const plan = (over: Partial<AppShopPlan>): AppShopPlan => ({ id: "p", slug: "p", data: "5 GB", kind: "data", days: 30, start: null, popular: false, ...over });
const place = (slug: string, speed: string, plans: AppShopPlan[]) =>
  ({ slug, name: slug, scope: "countries", flags: [], names: [slug], planCount: plans.length, networks: [], moreNetworks: 0, speed, hotspot: false, plans }) as AppShopDestination;

describe("dollar prices", () => {
  it("knows the Google Play price of every plan sold in the app", () => {
    expect(catalogue.productIds.filter((id) => !((playUsdCents(id) ?? 0) >= 100))).toEqual([]);
    expect(playUsdCents("esim_jp_10_30")).toBe(1049);
  });

  it("shows dollars even when Google answers in another currency", () => {
    const [japan] = withPlayUsd([place("japan", "5G", [plan({ productId: "esim_jp_10_30" }), plan({ productId: "unknown" })])]);
    const google = new Map([["esim_jp_10_30", { currency: "MAD", value: "105" }]]);
    const price = planPrice(japan.plans[0], google, "en")!;
    expect(price.format(price.value)).toBe("$10.49");
    expect(fromPrice(japan, google, "en")!.value).toBe(10.49);
    expect(japan.plans[1].playUsd).toBeUndefined();
  });

  it("does not ask Google for prices it already has, and says who sets the final one", () => {
    expect(source("components/app-shop/app-shop.tsx")).toContain("if (ids.length === 0) continue;");
    expect(source("components/app-shop/app-plan-page.tsx")).toContain('t("appStore.usdNote")');
    for (const locale of locales) expect((dictionaries[locale] as Record<string, string>)["appStore.usdNote"]).toContain("Google Play");
  });
});

describe("filters", () => {
  const list = [
    place("a", "4G/5G", [plan({ slug: "a1", data: "1 GB", days: 7 }), plan({ slug: "a2", data: "20 GB", days: 30 })]),
    place("b", "4G", [plan({ slug: "b1", data: "10 GB", days: 15 })]),
  ];
  const run = (over: object) => filterShop(list, { ...NO_FILTER, ...over }).map((item) => `${item.slug}:${item.plans.map((p) => p.slug)}`);

  it("keeps the very same list when nothing is chosen", () => {
    expect(filterShop(list, NO_FILTER)).toBe(list);
  });

  it("keeps only fitting plans and places", () => {
    expect(run({ gigabytes: 10 })).toEqual(["a:a2", "b:b1"]);
    expect(run({ days: 30 })).toEqual(["a:a2"]);
    expect(filterShop(list, { ...NO_FILTER, days: 30 })[0].planCount).toBe(1);
    expect(run({ fiveG: true })).toEqual(["a:a1,a2"]);
    expect(run({ gigabytes: 20, days: 30, fiveG: true })).toEqual(["a:a2"]);
  });

  it("counts daily, small and unlimited plans", () => {
    expect(planGigabytes({ kind: "daily", data: "1 GB", days: 7 })).toBe(7);
    expect(planGigabytes({ kind: "data", data: "500 MB", days: 1 })).toBe(0.5);
    expect(planGigabytes({ kind: "unlimited", data: "", days: 1 })).toBe(Infinity);
  });
});

describe("globe", () => {
  it("is drawn in code only, and hidden from screen readers", () => {
    const html = renderToStaticMarkup(<StoreGlobe />);
    expect(html).toMatch(/^<div class="es-globe" aria-hidden="true">/);
    expect(html).not.toMatch(/<img|<image|<video|href=|url\((?!#)/);
    expect(source("components/app-shop/store-globe.css")).not.toContain("url(");
  });

  it("only changes place, rests off the screen and obeys reduced motion", () => {
    const css = source("components/app-shop/store-globe.css");
    for (const frames of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)) expect(frames[1]).not.toMatch(/^\s*(top|left|width|height|filter):/m);
    expect(css).toContain(".es-globe[data-rest] *");
    for (const file of ["store-globe.css", "store-help.css"]) {
      const block = source(`components/app-shop/${file}`).split("@media (prefers-reduced-motion: reduce)")[1];
      expect(block, file).toContain("animation: none !important");
    }
  });

  it("never holds up the plans: globe and sheets load after them, when the phone is idle", () => {
    const shop = source("components/app-shop/app-shop.tsx");
    expect(shop).toContain("{extras ? <StoreGlobe /> : null}");
    expect(shop).toMatch(/if \(!settled \|\| !isAndroidAppSession\(\)\) return;\n\s+return whenIdle\(/);
    for (const part of ["store-globe", "store-help"]) {
      expect(shop).not.toMatch(new RegExp(`^import (?!type)[^\\n]*${part}`, "m"));
      expect(source("app/layout.tsx")).not.toContain(part);
    }
  });
});

describe("help sheets", () => {
  it("have every text in the four languages", () => {
    for (const locale of locales) {
      const texts = helpTexts[locale];
      expect(texts.tip).toContain("*#06#");
      expect(texts.tip).toContain("EID");
      expect(texts.steps).toHaveLength(3);
      for (const brand of PHONE_BRANDS) expect(texts.brands[brand].models, `${locale} ${brand}`).toHaveLength(PHONE_SUPPORT[brand].length);
    }
    expect(new Set(locales.map((locale) => helpTexts[locale].locked)).size).toBe(locales.length);
  });

  it("stay out of the texts every page carries", () => {
    for (const locale of locales) expect(Object.values(dictionaries[locale])).not.toContain(helpTexts[locale].locked);
  });

  it("close with the phone's back button and hold the keyboard inside", () => {
    const sheet = source("components/app-shop/store-help.tsx");
    expect(sheet).toContain("showModal()");
    expect(sheet).toContain('addEventListener("popstate", onBack)');
  });
});
