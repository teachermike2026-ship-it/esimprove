/**
 * Android app only: the Shop screen (countries that open in place) and its
 * plan sheet. Covers the data it loads, the price rule, search, wording and
 * the markup the website receives (hidden).
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/components/i18n-provider";
import { buildAppShop, popularPlanSlug, shopNetworks, shopScope, shopSpeed, shopStart } from "@/lib/app-shop";
import { fromPriceText, planDataText, planPriceText, plansPhrase, searchShop } from "@/lib/app-shop-view";
import type { AppShopPlanRow, DestinationSummary } from "@/lib/catalog";
import { locales, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { enAppShop } from "@/lib/i18n/dictionaries/app-shop";
import { createTranslator } from "@/lib/i18n/translate";
import { appPlanSlugs, isPlanSoldInApp } from "@/lib/play-billing/app-listing";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/actions/cart", () => ({ addToCartAction: async () => undefined }));

import { AppShop } from "@/components/app-shop/app-shop";
import { PlanSheet, swipeCloses } from "@/components/app-shop/plan-sheet";

const source = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const tFor = (locale: Locale) => createTranslator(getDictionary(locale) as Record<string, string>);
const strip = (text: string | null) => text?.replace(/[⁦⁩]/g, "");
const wrap = (node: React.ReactNode, locale: Locale = "en") =>
  renderToStaticMarkup(
    <I18nProvider locale={locale} dir={locale === "ar" ? "rtl" : "ltr"} dictionary={getDictionary(locale)}>
      {node}
    </I18nProvider>,
  );

const destination = (id: string, countryCode: string, name: string, coverage?: string[]) =>
  ({ id, slug: id, countryCode, name, coverage: coverage ?? null }) as unknown as DestinationSummary;
const row = (slug: string, destinationId: string, dataGb: number, days: number, priceMinor: number): AppShopPlanRow => ({
  id: `plan_${slug}`,
  slug,
  destinationId,
  dataMb: dataGb * 1024,
  validityDays: days,
  priceMinor,
  currency: "USD",
  networkSummary: "SFR (5G), Orange (4G) and 3 more",
  features: ["Data-only plan", "Network: 4G/5G", "Validity starts on first connection"],
  kind: "data",
});

const DESTINATIONS = [
  destination("global", "GL-120", "Global", ["FR", "US"]),
  destination("europe", "EU-42", "Europe", ["AL", "FR", "ES"]),
  destination("andorra", "AD", "Andorra"),
  destination("france", "FR", "France"),
];
const appFr = [...appPlanSlugs()].filter((slug) => /^esim-fr-\d+-\d+$/.test(slug));
const ROWS = [
  ...appFr.map((slug, index) => row(slug, "france", [1, 3, 5, 10, 20][index]!, 30, 500 + index * 100)),
  row("website-only-plan", "france", 2, 7, 199),
  row("europe-5", "europe", 5, 30, 900),
  row("global-5", "global", 5, 30, 2900),
  row("andorra-5", "andorra", 5, 30, 700),
];

describe("shop data", () => {
  it("sorts codes into countries, regions and global", () => {
    expect([shopScope("FR"), shopScope("EU-42"), shopScope("GL-120")]).toEqual(["countries", "regions", "global"]);
  });

  it("lists countries first, the most visited at the top, then regions and global", () => {
    const shop = buildAppShop(DESTINATIONS, ROWS, "en", "in_app");
    expect(shop.map((d) => [d.slug, d.scope])).toEqual([
      ["france", "countries"],
      ["andorra", "countries"],
      ["europe", "regions"],
      ["global", "global"],
    ]);
    expect(shop[0]!.flags).toEqual(["FR"]);
    expect(shop[2]!.flags[0]).toBe("FR");
    expect(shop[3]!.flags).toEqual([]);
  });

  it("with Google Play: only plans sold in the app, their Google product, and no website price at all", () => {
    expect(appFr.length).toBeGreaterThan(1);
    const shop = buildAppShop(DESTINATIONS, ROWS, "en", "play_billing");
    expect(shop.map((d) => d.slug)).toEqual(["france"]);
    expect(shop[0]!.planCount).toBe(appFr.length);
    for (const plan of shop[0]!.plans) {
      expect(isPlanSoldInApp(plan.slug)).toBe(true);
      expect(plan.productId).toMatch(/^esim_fr_/);
    }
    expect(JSON.stringify(shop)).not.toMatch(/price|currency|USD/i);
  });

  it("where the app may not show prices (website_only), sends none either", () => {
    expect(JSON.stringify(buildAppShop(DESTINATIONS, ROWS, "en", "website_only"))).not.toMatch(/price|currency|productId/i);
  });

  it("where the app sells through the website checkout, carries the real catalogue price", () => {
    const france = buildAppShop(DESTINATIONS, ROWS, "en", "in_app")[0]!;
    expect(france.plans.find((plan) => plan.slug === "website-only-plan")).toMatchObject({ priceMinor: 199, currency: "USD", days: 7, data: "2 GB" });
    expect(fromPriceText(france, new Map(), "en")).toBe("$1.99");
  });

  it("lists at most six plans and always the cheapest", () => {
    const many = Array.from({ length: 12 }, (_, index) => row(`p${index}`, "andorra", index + 1, 30, 1000 - index * 10));
    const [andorra] = buildAppShop(DESTINATIONS, many, "en", "in_app");
    expect(andorra!.plans).toHaveLength(6);
    expect(andorra!.planCount).toBe(12);
    expect(andorra!.plans.some((plan) => plan.slug === "p11")).toBe(true);
  });

  it("names destinations in the visitor's language", () => {
    expect(buildAppShop(DESTINATIONS, ROWS, "es", "in_app")[0]!.name).toBe("Francia");
    expect(buildAppShop(DESTINATIONS, ROWS, "ar", "in_app")[0]!.name).toBe("فرنسا");
  });

  it("reads networks, speed and start from the supplier's own words", () => {
    expect(shopNetworks(["SFR (5G), Orange (4G) and 3 more"])).toEqual({ names: ["SFR", "Orange"], more: 3 });
    expect(shopNetworks(["SFR"])).toEqual({ names: ["SFR"], more: 0 });
    expect(shopSpeed([["Network: 3G/4G"], ["Network: 5G"]])).toBe("4G/5G");
    expect(shopSpeed([["Network: 3G"]])).toBe("3G");
    expect(shopSpeed([["Data-only plan"]])).toBe("");
    expect(shopStart(["Validity starts on first connection"])).toBe("connect");
    expect(shopStart(["Validity starts when the eSIM is installed"])).toBe("install");
    expect(shopStart([])).toBeNull();
  });

  it("shows Hotspot only when the supplier states it for every plan", () => {
    const stated = { ...row("a", "andorra", 5, 30, 1), features: ["Hotspot allowed"] };
    expect(buildAppShop(DESTINATIONS, ROWS, "en", "in_app").every((d) => !d.hotspot)).toBe(true);
    expect(buildAppShop(DESTINATIONS, [stated], "en", "in_app")[0]!.hotspot).toBe(true);
    expect(buildAppShop(DESTINATIONS, [stated, row("b", "andorra", 1, 7, 1)], "en", "in_app")[0]!.hotspot).toBe(false);
  });

  it("gives one Popular badge: the plan closest to 5 GB for a week or more", () => {
    const plan = (slug: string, gb: number, days: number) => ({ slug, dataMb: gb * 1024, days, kind: "data" as const });
    expect(popularPlanSlug([plan("a", 1, 7), plan("b", 5, 30), plan("c", 20, 30)])).toBe("b");
    expect(popularPlanSlug([plan("a", 5, 1), plan("b", 3, 15)])).toBe("b");
    expect(popularPlanSlug([plan("a", 5, 30)])).toBeNull();
  });
});

describe("shop texts", () => {
  const [france] = buildAppShop(DESTINATIONS, ROWS, "en", "play_billing");

  it("shows only Google's price, and none when Google gives none", () => {
    const plan = france!.plans[0]!;
    expect(planPriceText(plan, new Map(), "en")).toBeNull();
    expect(fromPriceText(france!, new Map(), "en")).toBeNull();
    const prices = new Map(france!.plans.map((p, index) => [p.productId!, { currency: "EUR", value: String(9 - index) }]));
    expect(planPriceText(plan, prices, "en")).toBe("€9.00");
    expect(fromPriceText(france!, prices, "en")).toBe(`€${9 - france!.plans.length + 1}.00`);
  });

  it("counts plans correctly, Arabic included", () => {
    expect([1, 2, 4, 19].map((n) => plansPhrase(tFor("en"), n))).toEqual(["1 plan", "2 plans", "4 plans", "19 plans"]);
    expect([1, 2, 4, 19].map((n) => plansPhrase(tFor("ar"), n))).toEqual(["باقة واحدة", "باقتان", "4 باقات", "19 باقة"]);
  });

  it("writes daily and unlimited plans plainly", () => {
    expect(strip(planDataText(tFor("en"), { kind: "daily", data: "1 GB" }))).toBe("1 GB/day");
    expect(planDataText(tFor("fr"), { kind: "unlimited", data: "" })).toBe("Illimité");
  });

  it("finds countries, regions and global plans by name in any language", () => {
    const shop = buildAppShop(DESTINATIONS, ROWS, "en", "in_app");
    expect(searchShop(shop, "francia")[0]!.slug).toBe("france");
    expect(searchShop(shop, "فرنسا")[0]!.slug).toBe("france");
    expect(searchShop(shop, "euro")[0]!.slug).toBe("europe");
    expect(searchShop(shop, "zzz")).toEqual([]);
    expect(searchShop(shop, " ")).toEqual([]);
  });

  it("has every text in four languages", () => {
    for (const locale of locales) {
      const dictionary = getDictionary(locale) as Record<string, string>;
      for (const key of Object.keys(enAppShop)) expect(dictionary[key], `${locale} ${key}`).toBeTruthy();
    }
    expect((getDictionary("es") as Record<string, string>)["appShop.buyNow"]).toBe("Comprar ahora");
  });
});

describe("shop screen", () => {
  it.each(locales)("is hidden in the website's HTML, with no plan data in it (%s)", (locale) => {
    const html = wrap(<AppShop />, locale);
    expect(html).toMatch(/^<section[^>]* hidden=""/);
    expect(html).toContain('aria-pressed="true"');
    expect(html.match(/aria-pressed/g)).toHaveLength(3);
    expect(html).not.toContain("es-shop-card");
  });

  it("is first on the home page and replaces the website home in the app only", () => {
    const home = source("app/page.tsx");
    expect(home.indexOf("<AppShop />")).toBeLessThan(home.indexOf('<div className="es-home">'));
    expect(source("app/layout.tsx")).toContain('import "./android-app-shop.css";');
    expect(source("app/android-app-shop.css")).toMatch(/html\[data-android-app="1"\] \.es-home \{\s*display: none !important;/);
  });

  it("only touches its own classes, apart from hiding the website home", () => {
    const css = source("app/android-app-shop.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const selectors = [...css.matchAll(/([^{}]+)\{/g)].flatMap((match) => match[1]!.split(",")).map((s) => s.trim());
    for (const selector of selectors) {
      if (/^(@|from$|to$|html\[data-android-app="1"\] \.es-home$)/.test(selector)) continue;
      expect(selector).toMatch(/\.es-(shop|sheet)/);
    }
  });

  it("switches every movement off with reduced motion", () => {
    const css = source("app/android-app-shop.css");
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toContain("animation: none !important");
    expect(block).toContain("transition: none !important");
    expect(source("components/app-shop/app-shop.tsx")).toContain('reduced ? "instant" : "smooth"');
  });
});

describe("plan sheet", () => {
  const plan = { id: "plan_1", slug: "esim-fr-5-30", data: "5 GB", kind: "data" as const, days: 30, popular: true };
  const sheet = (props: Partial<React.ComponentProps<typeof PlanSheet>>, locale: Locale = "en") =>
    wrap(
      <PlanSheet
        plan={{ ...plan, start: "connect", priceMinor: 709, currency: "USD" }}
        name="France"
        flag={null}
        data="5 GB"
        price="$7.09"
        onClosed={() => undefined}
        {...props}
      />,
      locale,
    );

  it("shows Data, Days and Price, three checks and a Buy now form for exactly this plan", () => {
    const html = sheet({});
    expect([...html.matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1])).toEqual(["Data", "Days", "Price"]);
    expect(html).toContain("Starts when you arrive and connect");
    expect(html).toContain("QR code in minutes");
    expect(html).toContain("Keep WhatsApp and your home SIM");
    expect(html).toContain('name="planId" value="plan_1"');
    expect(html).toContain('name="checkout" value="1"');
    expect(html).toContain("Buy now");
  });

  it("without a price shows data and days only", () => {
    const html = sheet({ price: null, plan: { ...plan, start: "connect", productId: "esim_fr_5_30" } });
    expect([...html.matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1])).toEqual(["Data", "Days"]);
    expect(html).not.toContain("planId");
  });

  it("does not promise an email to a guest, nor a start the supplier does not state", () => {
    const html = sheet({ plan: { ...plan, start: "install", productId: "esim_fr_5_30" } });
    expect(html).toContain("also by email if you are signed in");
    expect(html).toContain("Starts when you install it");
    expect(sheet({ plan: { ...plan, start: null } })).not.toContain("Starts when");
  });

  it("in website_only mode links to the plan page instead of selling", () => {
    const html = sheet({ price: null, plan: { ...plan, start: "connect" } }, "fr");
    expect(html).toContain('href="/fr/plans/esim-fr-5-30"');
    expect(html).not.toContain("<form");
  });

  it("closes on a long or a quick swipe down, not on a small or upward one", () => {
    expect(swipeCloses(140, 900)).toBe(true);
    expect(swipeCloses(60, 60)).toBe(true);
    expect(swipeCloses(60, 600)).toBe(false);
    expect(swipeCloses(10, 5)).toBe(false);
    expect(swipeCloses(-200, 100)).toBe(false);
  });

  it("buys through the existing Google Play button, with the purchase code untouched", () => {
    expect(source("components/app-shop/plan-sheet.tsx")).toContain("<PlayBillingBuy productId={plan.productId}");
    expect(source("components/play-billing-buy.tsx")).toContain("data: { sku: productId }");
  });
});
