/**
 * Android app only: the floating glass tab bar with three tabs (Store,
 * My eSIMs, Profile). What the old Help tab opened now lives in Profile.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/components/i18n-provider";
import { APP_TABS, activeAppTab } from "@/lib/app-tabs";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { locales, type Locale } from "@/lib/i18n/config";

const location = vi.hoisted(() => ({ path: "/", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.path,
  useSearchParams: () => new URLSearchParams(location.search),
}));

import { AppTabBar } from "@/components/app-tab-bar";

const source = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const css = source("app/android-app-tabs.css");
const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`(?:^|\\n)${escaped} \\{([^}]*)\\}`))?.[1] ?? "";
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

describe("three tabs", () => {
  it.each([
    ["en", ["Store", "My eSIMs", "Profile"], ["/", "/portal", "/portal/profile"]],
    ["es", ["Tienda", "Mis eSIMs", "Perfil"], ["/es", "/es/portal", "/es/portal/profile"]],
    ["fr", ["Boutique", "Mes eSIMs", "Profil"], ["/fr", "/fr/portal", "/fr/portal/profile"]],
    ["ar", ["المتجر", "شرائحي", "الملف الشخصي"], ["/ar", "/ar/portal", "/ar/portal/profile"]],
  ] as const)("in %s: icon above a translated label", (locale, names, hrefs) => {
    const html = render(locale);
    expect([...html.matchAll(/<span>([^<]*)<\/span>/g)].map((match) => match[1])).toEqual(names);
    expect([...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1])).toEqual(hrefs);
    expect(html.match(/<svg/g)).toHaveLength(3);
    expect(html).toMatch(/<svg[\s\S]*?<\/svg><span>/);
  });

  it("has one sliding pill and tells CSS which tab is active", () => {
    location.path = "/es/portal";
    const html = render("es");
    expect(html.match(/es-app-tab-pill/g)).toHaveLength(1);
    expect(html).toContain("--es-tab-index:1");
    expect(html).toContain("--es-tab-count:3");
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html.match(/data-active=""/g)).toHaveLength(1);
  });

  it("stays hidden in the HTML, so the website never shows it", () => {
    expect(render("en")).toMatch(/^<nav[^>]* hidden=""/);
  });

  it.each([
    ["/", "shop"], ["/ar/destinations/japan", "shop"], ["/plans/esim-jp-5-30", "shop"],
    ["/portal", "esims"], ["/fr/portal/orders/ES-1", "esims"],
    ["/contact", "account"], ["/es/guides/install-ios", "account"], ["/portal/support/1", "account"],
    ["/compatibility", "account"], ["/legal/faq", "account"], ["/portal/profile", "account"],
  ])("%s highlights %s", (path, tab) => {
    expect(activeAppTab(path)).toBe(tab);
  });

  it("has every text in every language", () => {
    for (const locale of locales) {
      const words = dictionaries[locale] as Record<string, string>;
      const keys = [
        ...APP_TABS.map((tab) => tab.labelKey),
        "appTabs.label",
        "appTabs.help",
        "appAccount.contact",
        "appAccount.support",
        "appAccount.guides",
        "appAccount.compatibility",
      ];
      for (const key of keys) expect(words[key], `${locale} ${key}`).toBeTruthy();
    }
  });
});

describe("nothing from the old Help tab is lost", () => {
  it("Profile lists contact, support requests, guides, compatibility and the FAQ", () => {
    const menu = source("components/app-account-menu.tsx");
    for (const part of ['"/contact"', '"/guides"', '"/compatibility"', '"/legal/faq"', '"/portal/support"', "appAccount.support"]) {
      expect(menu).toContain(part);
    }
  });
});

describe("glass style", () => {
  const bar = rule('html[data-android-app="1"] .es-app-tabbar[hidden]');
  const pill = rule('html[data-android-app="1"] .es-app-tab-pill');

  it("floats above the bottom edge with side margins, fully rounded", () => {
    expect(bar).toContain("position: fixed !important");
    expect(bar).toContain("inset-inline: 14px !important");
    expect(bar).toContain("bottom: calc(var(--app-tabs-gap) + var(--app-tabs-safe)) !important");
    expect(bar).toContain("border-radius: 999px");
    expect(css).toContain("--app-tabs-safe: env(safe-area-inset-bottom, 0px)");
  });

  it("is frosted glass: blur, white gradient, inset highlight, big shadow, grain", () => {
    expect(bar).toContain("backdrop-filter: blur(24px) saturate(1.3)");
    expect(bar).toContain("-webkit-backdrop-filter: blur(24px) saturate(1.3)");
    expect(bar).toContain("linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.04))");
    expect(bar).toMatch(/inset 0 1px 0 rgba\(255, 255, 255/);
    expect(css).toContain("feTurbulence");
  });

  it("uses Esimprove colours, not lime or brown", () => {
    expect(css).toContain("--app-tabs-active: #1d63ed");
    expect(css).not.toMatch(/lime|#(?:a3e635|84cc16|c6ff00|8b4513|a0522d|795548)\b/i);
  });

  it("slides the pill with a spring, mirrored for Arabic", () => {
    expect(pill).toContain("transition: transform 520ms cubic-bezier(0.34, 1.56, 0.64, 1)");
    expect(pill).toContain("var(--es-tab-index, 0) * 100% * var(--es-tab-dir)");
    expect(rule('html[data-android-app="1"][dir="rtl"] .es-app-tab-pill')).toContain("--es-tab-dir: -1");
  });

  it("bounces the tapped icon, respects reduced motion and shows focus", () => {
    expect(css).toContain("@keyframes es-app-tab-bounce");
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/\.es-app-tab-pill[\s\S]*transition: none[\s\S]*animation: none/);
    expect(rule(".es-app-tab:focus-visible")).toContain("outline: 2px solid");
  });

  it("keeps the last item of every page above the bar", () => {
    expect(rule('html[data-android-app="1"] body')).toContain("padding-bottom: calc(var(--app-tabs-space) + 16px)");
    expect(css).toContain("--app-tabs-space: calc(var(--app-tabs-height) + var(--app-tabs-gap) + var(--app-tabs-safe))");
  });
});
