/**
 * Android app only: the app in the "Esimprove app animations demo" layout,
 * with the app's own colours and logo: floating glass tab bar, Store, plan
 * page, My eSIMs, Profile, and less website text.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/components/i18n-provider";
import { APP_TABS, activeAppTab, appTabIndex } from "@/lib/app-tabs";
import { parseLikes } from "@/lib/app-likes";
import { esimTime, summarizeStats } from "@/lib/app-my-esims";
import { CARD_PALETTES, cardPalette, fromPrice, planPrice, startPlan } from "@/lib/app-store-view";
import type { AppShopDestination } from "@/lib/app-shop-types";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { enAppStore } from "@/lib/i18n/dictionaries/app-store";
import { locales, type Locale } from "@/lib/i18n/config";
import { ROBOTS_DISALLOW } from "@/lib/robots";

const location = vi.hoisted(() => ({ path: "/", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.path,
  useSearchParams: () => new URLSearchParams(location.search),
}));

import { AppTabBar, settlePage } from "@/components/app-tab-bar";
import { shouldPlayIntro } from "@/components/app-shop/app-intro";

const source = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const rule = (css: string, selector: string) => {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf("}", at));
};

function render(locale: Locale): string {
  return renderToStaticMarkup(
    <I18nProvider locale={locale} dir={locale === "ar" ? "rtl" : "ltr"} dictionary={dictionaries[locale]}>
      <AppTabBar />
    </I18nProvider>,
  );
}

beforeEach(() => {
  location.path = "/";
  location.search = "";
});

describe("tab bar like the demo", () => {
  it("has Store, My eSIMs and Profile, with the pill on the active tab", () => {
    location.path = "/my-esims";
    const html = render("en");
    expect(APP_TABS.map((tab) => tab.id)).toEqual(["shop", "esims", "account"]);
    expect(html).toContain("--es-tab-index:1");
    expect(html).toContain("--es-tab-count:3");
    expect(html).toContain('class="es-app-tab-pill"');
    expect(html.match(/data-active=""/g)).toHaveLength(1);
    // No liked plans in the server HTML: the badge is there but not shown.
    expect(html).toMatch(/class="es-app-tab-badge" aria-hidden="true">0</);
    expect(html).not.toMatch(/es-app-tab-badge" data-on/);
  });

  it("knows each tab's place and keeps help pages on Profile", () => {
    expect([appTabIndex("shop"), appTabIndex("esims"), appTabIndex("account")]).toEqual([0, 1, 2]);
    expect(activeAppTab("/ar/my-esims")).toBe("esims");
    expect(activeAppTab("/fr/contact")).toBe("account");
    expect(activeAppTab("/plans/esim-fr-5-15")).toBe("shop");
  });

  it("stretches the pill as it slides and hops the new icon", () => {
    const bar = source("components/app-tab-bar.tsx");
    expect(bar).toContain("scaleX(1.3) scaleY(.92)");
    expect(bar).toContain("cubic-bezier(.3,.8,.3,1)");
    const css = source("app/android-app-tabs.css");
    expect(css).toContain("@keyframes es-app-tab-hop");
    expect(css).toContain("translateY(-5px) scale(1.12)");
  });

  it("is the demo's floating glass bar", () => {
    const css = source("app/android-app-tabs.css");
    const bar = rule(css, 'html[data-android-app="1"] .es-app-tabbar[hidden]');
    expect(css).toContain("--app-tabs-height: 70px");
    expect(bar).toContain("border-radius: 35px");
    expect(bar).toContain("backdrop-filter: blur(20px) saturate(1.6)");
    expect(bar).toContain("background: var(--app-glass)");
    expect(rule(css, 'html[data-android-app="1"] .es-app-tab-pill')).toContain("border-radius: 29px");
    expect(css).toMatch(/html\[data-android-app="1"\]\[dir="rtl"\] \.es-app-tab-pill \{\s*--es-tab-dir: -1;/);
  });

  it("steps aside while a plan page or the search is open", () => {
    expect(source("app/android-app-tabs.css")).toMatch(/\[data-app-overlay\] \.es-app-tabbar\[hidden\] \{\s*transform: translateY\(160%\)/);
  });
});

describe("tab switches always end on the full page", () => {
  it("stops every page movement and clears what it left behind", () => {
    const cancel = vi.fn();
    const removed: string[] = [];
    const main = {
      getAnimations: () => [{ cancel }, { cancel }],
      style: { removeProperty: (name: string) => removed.push(name) },
    } as unknown as Element;
    settlePage(main);
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(removed).toEqual(["transform", "opacity"]);
    expect(() => settlePage(null)).not.toThrow();
  });

  it("settles on every new page, on a page from the browser cache, and after a time limit", () => {
    const bar = source("components/app-tab-bar.tsx");
    expect(bar).toContain('window.addEventListener("pageshow", restore)');
    expect(bar).toContain("LEAVE_SAFETY_MS = 1500");
    expect(bar.match(/settlePage\(/g)!.length).toBeGreaterThanOrEqual(5);
    // The leaving page and the plan page dimming use separate, unique class-free movements.
    expect(source("app/android-app-ui.css")).not.toMatch(/\.es-app-leave|\.es-app-enter/);
  });

  it("keeps the leaving movement only on the page area, never on the bar", () => {
    const bar = source("components/app-tab-bar.tsx");
    expect(bar).toContain('document.getElementById("main")');
    expect(bar).not.toMatch(/closest\(|\.es-app-tabbar"\)\.animate/);
  });
});

describe("colours and logo", () => {
  it("uses the app's own colours, not the demo's green", () => {
    const ui = source("app/android-app-ui.css");
    expect(ui).toContain("--app-g: #1d63ed");
    expect(ui).toContain("--app-ink: #11182c");
    for (const file of ["app/android-app-ui.css", "app/android-app-shop.css", "app/android-app-tabs.css"]) {
      expect(source(file), file).not.toMatch(/#12a35a|#0a7a41|#e2f6ea|#f3f6f3/i);
    }
  });

  it("draws the original logo's own strokes", () => {
    const svg = source("public/brand/esimprove-mark.svg");
    const parts = source("components/app-shop/store-parts.tsx");
    for (const path of ["M43.6 19.6A19 19 0 1 0 48.6 44.4", "M14.6 37.2C22 31.4 29.4 38.6 37.4 32.8 43.2 28.6 47.6 21 52.6 14.6"]) {
      expect(svg).toContain(path);
      expect(parts).toContain(path);
    }
  });

  it("never plays the opening at app start, only when asked for", () => {
    expect(shouldPlayIntro("")).toBe(false);
    expect(shouldPlayIntro("?source=android-app")).toBe(false);
    expect(shouldPlayIntro("?intro=1")).toBe(true);
    const shop = source("components/app-shop/app-shop.tsx");
    expect(shop).toContain('get("intro") === "1") setIntro(true)');
    expect(shop).not.toContain("sessionStorage.getItem(INTRO_KEY)");
  });

  it("loads the plan page, search and opening only when the app opens them", () => {
    const shop = source("components/app-shop/app-shop.tsx");
    for (const part of ["app-plan-page", "app-search-panel", "app-intro"]) {
      expect(shop).toMatch(new RegExp(`dynamic\\(\\(\\) => import\\("@/components/app-shop/${part}"\\)`));
    }
  });
});

describe("Store data", () => {
  const destination: AppShopDestination = {
    slug: "france",
    name: "France",
    names: ["France"],
    scope: "countries",
    flags: ["FR"],
    planCount: 2,
    networks: [],
    moreNetworks: 0,
    speed: "",
    hotspot: false,
    plans: [
      { id: "a", slug: "a", data: "1 GB", kind: "data", days: 7, start: null, popular: false, priceMinor: 450, currency: "USD" },
      { id: "b", slug: "b", data: "5 GB", kind: "data", days: 15, start: null, popular: true, priceMinor: 1200, currency: "USD" },
    ],
  } as AppShopDestination;

  it("starts on the Popular plan and shows the real lowest price", () => {
    expect(startPlan(destination)?.slug).toBe("b");
    const price = fromPrice(destination, new Map(), "en")!;
    expect(price.value).toBe(4.5);
    expect(price.format(price.value)).toBe("$4.50");
    expect(planPrice(destination.plans[1]!, new Map(), "en")!.format(12)).toBe("$12.00");
    // A count-up frame just below zero must never break the screen.
    expect(price.format(-0.004)).toBe("$0.00");
  });

  it("gives each destination the same card colours every time", () => {
    expect(cardPalette("france")).toBe(cardPalette("france"));
    expect(CARD_PALETTES).toContain(cardPalette("japan"));
  });

  it("keeps liked plans as clean slugs only", () => {
    expect(parseLikes('["france","france","Bad Slug",3,"japan"]')).toEqual(["france", "japan"]);
    expect(parseLikes("not json")).toEqual([]);
    expect(parseLikes(JSON.stringify(Array.from({ length: 80 }, (_, i) => `d${i}`)))).toHaveLength(50);
  });
});

describe("My eSIMs and Profile", () => {
  it("counts eSIMs, countries and GB from paid orders", () => {
    expect(
      summarizeStats([
        { quantity: 2, dataMb: 5120, countryCode: "FR" },
        { quantity: 1, dataMb: 0, countryCode: "FR" },
        { quantity: 1, dataMb: 10240, countryCode: "JP" },
      ]),
    ).toEqual({ esims: 4, countries: 2, gigabytes: 20 });
  });

  it("shows days left and time used of an active eSIM", () => {
    const now = new Date("2026-12-10T00:00:00Z");
    const time = esimTime(
      { activatedAt: new Date("2026-12-05T00:00:00Z"), expiresAt: new Date("2026-12-20T00:00:00Z"), validityDays: 15 },
      now,
    )!;
    expect(time.daysLeft).toBe(10);
    expect(time.used).toBeCloseTo(1 / 3);
    expect(esimTime({ activatedAt: null, expiresAt: null, validityDays: 7 }, now)).toBeNull();
  });

  it("is a private page", () => {
    expect(ROBOTS_DISALLOW).toContain("/my-esims");
    expect(source("app/my-esims/page.tsx")).toContain("robots: { index: false, follow: false }");
  });

  it("holds the footer's links on Profile in short groups", () => {
    const menu = source("components/app-account-menu.tsx");
    for (const part of [
      "appStore.groupMore", "appStore.groupHelp", "appStore.groupLegal", "appStore.groupAccount",
      '"/about"', '"/about#how-it-works"', '"/compatibility"', '"/legal/faq"',
      '"/contact"', '"/legal/refunds"', '"/legal/esim-service"',
      '"/legal/terms"', '"/legal/privacy"', '"/legal/cookies"', '"/legal/notice"', '"/legal/accessibility"', '"/privacy/request"',
      "appStore.signInOrCreate", "footer.myOrders", "<CookieSettingsButton", "<AppCount",
    ]) {
      expect(menu, part).toContain(part);
    }
  });
});

describe("less text in the app", () => {
  it("hides the long plan and destination texts in the app only", () => {
    // Also beats the app-only "show" rule ([data-play-only][hidden]) of the app's own picks box.
    expect(source("app/android-app-ui.css")).toMatch(
      /html\[data-android-app="1"\] \[data-app-trim\],\nhtml\[data-android-app="1"\] \[data-app-trim\]\[data-play-only\]\[hidden\] \{\s*display: none !important;/,
    );
    const destination = source("app/destinations/[slug]/page.tsx");
    expect(destination).toContain('<div key={index} className="card form" data-app-trim="" {...marks}>');
    expect(destination).toContain('<p className="muted" data-app-trim="">{t("catalog.compareBody")}</p>');
    expect(destination).toContain('<p className="lead" data-app-trim="">{destinationDescription}</p>');
    expect(source("app/plans/[slug]/page.tsx")).toContain('aria-labelledby="plan-faqs" data-app-trim=""');
  });

  it("keeps the website footer out of the app", () => {
    expect(source("app/android-app-tabs.css")).toMatch(/html\[data-android-app="1"\] \.es-footer \{\s*display: none !important;/);
  });
});

describe("texts", () => {
  it("has every new text in four languages", () => {
    for (const locale of locales) {
      const words = dictionaries[locale] as Record<string, string>;
      for (const key of Object.keys(enAppStore)) expect(words[key], `${locale} ${key}`).toBeTruthy();
    }
  });
});

describe("speed", () => {
  it("lets Netlify's network keep the app's plan list, which is the same for everyone", () => {
    const route = source("app/api/app-shop/route.ts");
    expect(route).toContain('"Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=86400"');
    // Nothing personal may be in a shared copy.
    expect(route).not.toMatch(/cookies\(|getCurrentUser|headers\(\)/);
  });
});

describe("app fixes after the first phone test", () => {
  it("keeps the page visible while a tab change loads, so it never goes blank", () => {
    const bar = source("components/app-tab-bar.tsx");
    const leave = bar.slice(bar.indexOf("const leave ="), bar.indexOf("return (\n    <nav"));
    expect(leave).toContain("opacity: 0.6");
    expect(leave).not.toMatch(/opacity: 0[,\s}]/);
  });

  it("shows the full country name on Store cards, with the price under it", () => {
    const shop = source("components/app-shop/app-shop.tsx");
    const card = shop.slice(shop.indexOf('<span className="es-shop-card-text">'), shop.indexOf('<span className="es-shop-card-end">'));
    expect(card).toContain("es-shop-card-name");
    expect(card).toContain("<CountedPrice");
    const css = source("app/android-app-shop.css");
    const rule = css.slice(css.indexOf(".es-shop .es-shop-card-text .es-shop-card-name {"));
    expect(rule.slice(0, rule.indexOf("}"))).toContain("white-space: normal");
  });

  it("hides technical sign-in notes in the app (website unchanged)", () => {
    const login = source("app/login/page.tsx");
    expect(login).toContain('<ul className="check-list" data-web-only="">');
    expect(source("components/auth-forms.tsx")).toContain('<span data-web-only="">{t("auth.adminTotpNote")}</span>');
    expect(source("app/android-app-simple.css")).toMatch(/html\[data-android-app="1"\] \[data-web-only\]/);
  });
});

describe("fonts", () => {
  it("uses two families only: Inter, and Cairo for Arabic letters", () => {
    const layout = source("app/layout.tsx");
    expect(layout).toContain('import { Cairo, Inter } from "next/font/google";');
    expect(layout.match(/= [A-Z][A-Za-z_]+\(\{/g)).toEqual(["= Inter({", "= Cairo({"]);
    // Only the basic Latin file: it has every letter of English, Spanish and French.
    expect(layout).toContain('subsets: ["latin"],');
    // English, Spanish and French pages never download the Arabic font.
    const arabic = layout.slice(layout.indexOf("Cairo({"));
    expect(arabic.slice(0, arabic.indexOf("});"))).toContain("preload: false");
    expect(layout).not.toMatch(/Manrope|manrope|Jakarta|jakarta/);
    expect(source("app/globals.css")).toContain("--font-sans: var(--font-inter), var(--font-arabic)");
    expect(source("app/android-app-ui.css")).toContain("--app-font: var(--font-inter), var(--font-arabic)");
    // Arabic: Cairo before Inter and before any built-in font, on the website and in the app.
    expect(source("app/globals.css")).toMatch(/html\[lang="ar"\] \{\s+--font-sans: var\(--font-arabic\), var\(--font-inter\)/);
    expect(source("app/android-app-ui.css")).toContain('html[lang="ar"][data-android-app="1"] {\n  --app-font: var(--font-arabic), var(--font-inter)');
    expect(arabic.slice(0, arabic.indexOf("});"))).toContain("adjustFontFallback: false");
  });
});

