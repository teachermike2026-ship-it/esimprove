/**
 * Android app only: the floating bottom tab bar (Store, My eSIMs, Profile),
 * and no website header or footer inside the app.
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

describe("app tab bar", () => {
  it.each([
    ["en", ["Store", "My eSIMs", "Profile"], ["/", "/my-esims", "/portal/profile"]],
    ["es", ["Tienda", "Mis eSIMs", "Perfil"], ["/es", "/es/my-esims", "/es/portal/profile"]],
    ["fr", ["Boutique", "Mes eSIMs", "Profil"], ["/fr", "/fr/my-esims", "/fr/portal/profile"]],
    ["ar", ["المتجر", "شرائحي", "الملف الشخصي"], ["/ar", "/ar/my-esims", "/ar/portal/profile"]],
  ] as const)("has three translated tabs in %s", (locale, names, hrefs) => {
    const html = render(locale);
    expect([...html.matchAll(/<span class="es-app-tab-label">([^<]*)<\/span>/g)].map((match) => match[1])).toEqual(names);
    expect([...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1])).toEqual(hrefs);
    expect(html.match(/<svg/g)).toHaveLength(3);
  });

  it("is hidden in the HTML, so the website never shows it", () => {
    expect(render("en")).toMatch(/^<nav[^>]* hidden=""/);
  });

  it("highlights exactly one tab", () => {
    location.path = "/fr/portal/profile";
    const html = render("fr");
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/href="\/fr\/portal\/profile"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/fr\/portal\/profile"/);
  });

  it.each([
    ["/", "shop"], ["/es", "shop"], ["/ar/destinations/japan", "shop"], ["/plans/esim-jp-5-30", "shop"],
    ["/my-esims", "esims"], ["/portal", "esims"], ["/fr/portal/orders/ES-1", "esims"], ["/orders", "esims"],
    ["/contact", "account"], ["/es/guides/install-ios", "account"], ["/portal/support/1", "account"],
    ["/portal/profile", "account"], ["/ar/legal/terms", "account"], ["/login", "account"],
  ])("%s belongs to %s", (path, tab) => {
    expect(activeAppTab(path)).toBe(tab);
  });

  it("keeps the tapped tab highlighted on the sign-in page", () => {
    expect(activeAppTab("/login", "/portal")).toBe("esims");
    expect(activeAppTab("/es/login", "/es/portal/profile?x=1")).toBe("account");
    expect(activeAppTab("/login", "https://example.com")).toBe("account");
    expect(activeAppTab("/login", "/login")).toBe("account");
    expect(activeAppTab("/plans", "/portal")).toBe("shop");
  });
});

describe("app tab bar styles", () => {
  it("floats at the bottom, above the phone's home bar, never at the top", () => {
    const rule = css.match(/html\[data-android-app="1"\] \.es-app-tabbar\[hidden\] \{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("position: fixed !important");
    expect(rule).toContain("inset-inline: 16px !important");
    expect(rule).toContain("bottom: calc(var(--app-tabs-gap) + var(--app-tabs-safe)) !important");
    expect(css).toContain("--app-tabs-safe: env(safe-area-inset-bottom, 0px)");
    expect(css).not.toMatch(/position:\s*sticky|\btop:\s*0/);
  });

  it("shows the bar and hides the header and footer only in the app", () => {
    const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)].flatMap((match) =>
      match[1]!.split(",").map((selector) => selector.trim()),
    );
    const scoped = selectors.filter((selector) => /\.es-(header|footer|app-tabs)\b|\bbody\b|consent/.test(selector));
    expect(scoped.length).toBeGreaterThan(4);
    for (const selector of scoped) expect(selector).toContain('[data-android-app="1"]');
  });

  it("is in the page chrome, which the admin does not use", () => {
    expect(source("app/layout.tsx")).toContain("tabBar={<AppTabBar />}");
    const chrome = source("components/site-chrome.tsx");
    expect(chrome.indexOf("{tabBar}")).toBeGreaterThan(chrome.indexOf("{footer}"));
  });
});

describe("what the header and footer offered stays reachable in the app", () => {
  it("is on the Account tab and the sign-in page", () => {
    expect(source("app/portal/profile/page.tsx")).toContain("<AppAccountMenu user={user} />");
    expect(source("app/login/page.tsx")).toContain("<AppAccountMenu user={null} />");
    const menu = source("components/app-account-menu.tsx");
    for (const part of ['data-app-only="block" hidden', "localeList.map", "<ThemeToggle", "<CookieSettingsButton", "logoutAction", "/legal/terms", "/legal/privacy", "/delete-account"]) {
      expect(menu).toContain(part);
    }
    expect(menu).not.toContain("/legal/payments");
  });

  it("has every text in every language", () => {
    for (const locale of locales) {
      const words = dictionaries[locale] as Record<string, string>;
      for (const key of [...APP_TABS.map((tab) => tab.labelKey), "appTabs.label", "appTabs.theme"]) {
        expect(words[key], `${locale} ${key}`).toBeTruthy();
      }
    }
  });
});
