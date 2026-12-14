/**
 * Dark mode (follows the device by default, sun/moon button to choose), the
 * header language + theme buttons next to Account / Sign in, the language links
 * keeping the Android app mode, and "Buy now" on plan cards.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { keepAppModeHref } from "@/components/keep-app-mode-links";
import { PlanBuyLabel, isPlanSoldInApp } from "@/components/plan-buy-label";
import { ThemeToggle } from "@/components/theme-toggle";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { THEME_STORAGE_KEY, isTheme, resolveTheme, themeBootScript } from "@/lib/theme";

const LOCALES = ["en", "fr", "es", "ar"] as const;
const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");

describe("theme choice", () => {
  it("follows the device setting until the visitor chooses", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(null, false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("purple", true)).toBe("dark");
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("system")).toBe(false);
  });

  it("sets data-theme before the first paint, from storage or prefers-color-scheme, never on /admin", () => {
    const script = themeBootScript();
    expect(script).toContain(JSON.stringify(THEME_STORAGE_KEY));
    expect(script).toContain("prefers-color-scheme: dark");
    expect(script).toContain('"data-theme"');
    expect(script).toContain("admin");
  });

  it("runs the boot script in the root layout and loads the dark styles", () => {
    const layout = source("app/layout.tsx");
    expect(layout).toContain("themeBootScript()");
    expect(layout).toContain('import "./dark-mode.generated.css";');
    expect(layout).toContain('import "./dark-mode.css";');
    expect(layout.indexOf('import "./dark-mode.css";')).toBeGreaterThan(layout.indexOf('import "./dark-mode.generated.css";'));
  });
});

describe("dark styles", () => {
  const dark = source("app/dark-mode.css");
  const generated = source("app/dark-mode.generated.css");

  it("gives every colour variable a dark value", () => {
    for (const name of ["--ink", "--ink-soft", "--paper", "--surface", "--line", "--teal-700", "--es-soft"]) {
      expect(dark).toMatch(new RegExp(`${name}: #`));
    }
    expect(dark).toContain("color-scheme: dark");
  });

  it("only applies in dark mode", () => {
    const selectors = generated
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("{")
      .slice(0, -1)
      .map((chunk) => chunk.split("}").pop()!.trim())
      .filter((sel) => sel && !sel.startsWith("@"));
    expect(selectors.length).toBeGreaterThan(100);
    for (const list of selectors) {
      for (const sel of list.split(",")) expect(sel.trim()).toMatch(/^(html|:root)\[data-theme="dark"\]/);
    }
  });

  it("keeps white text readable on solid green buttons", () => {
    expect(dark).toMatch(/\.button,[\s\S]*?background: #1d63ed;\s*color: #fff;/);
  });
});

describe("header buttons", () => {
  const header = source("components/site-header.tsx");

  it("puts the language and theme buttons right before Account / Sign in", () => {
    const prefs = header.indexOf('<div className="es-header-prefs">');
    expect(prefs).toBeGreaterThan(-1);
    expect(header.indexOf("<LanguageSwitcher />", prefs)).toBeGreaterThan(prefs);
    expect(header.indexOf("<ThemeToggle", prefs)).toBeGreaterThan(prefs);
    expect(header.indexOf('className="es-account"')).toBeGreaterThan(header.indexOf("<ThemeToggle"));
  });

  it("shows the language button on phones too", () => {
    expect(source("app/header-controls.css")).toMatch(/@media \(max-width: 1000px\) \{\s*\.es-header-prefs \.es-lang \{\s*display: block;/);
  });

  it("renders a theme button with a label and both icons", () => {
    const html = renderToStaticMarkup(<ThemeToggle toDarkLabel="Switch to dark mode" toLightLabel="Switch to light mode" />);
    expect(html).toContain('aria-label="Switch to dark mode"');
    expect(html).toContain('class="es-theme-moon"');
    expect(html).toContain('class="es-theme-sun"');
    expect(html).toContain('type="button"');
  });

  it("has the theme labels in four languages", () => {
    for (const locale of LOCALES) {
      const dictionary = getDictionary(locale) as Record<string, string>;
      expect(dictionary["theme.toDark"], locale).toBeTruthy();
      expect(dictionary["theme.toLight"], locale).toBeTruthy();
    }
  });
});

describe("language links keep the app mode", () => {
  it("adds ?source=android-app inside the app only", () => {
    expect(keepAppModeHref("/fr/plans/esim-fr-5-30", true)).toBe("/fr/plans/esim-fr-5-30?source=android-app");
    expect(keepAppModeHref("/en", true)).toBe("/en?source=android-app");
    expect(keepAppModeHref("/fr/plans?x=1", true)).toBe("/fr/plans?x=1&source=android-app");
    expect(keepAppModeHref("/fr/plans", false)).toBe("/fr/plans");
  });

  it("marks every language link", () => {
    expect(source("components/language-switcher.tsx")).toContain('data-keep-app-mode=""');
    expect(source("components/site-header.tsx")).toContain("<KeepAppModeLinks />");
  });
});

describe("Buy now on plan cards", () => {
  it("is translated", () => {
    const words = Object.fromEntries(LOCALES.map((l) => [l, (getDictionary(l) as Record<string, string>)["catalog.buyNow"]]));
    expect(words).toEqual({ en: "Buy now", fr: "Acheter", es: "Comprar", ar: "اشترِ الآن" });
  });

  it("says Buy now everywhere for a plan in the Play list", () => {
    expect(isPlanSoldInApp("esim-fr-5-30")).toBe(true);
    const html = renderToStaticMarkup(<PlanBuyLabel slug="esim-fr-5-30" buyNow="Buy now" details="Details" />);
    expect(html).toBe('<span data-plan-buy="">Buy now</span>');
  });

  it("says Buy now on the website but Details in the app for a plan not in the Play list", () => {
    expect(isPlanSoldInApp("esim-fr-1-daily")).toBe(false);
    const html = renderToStaticMarkup(<PlanBuyLabel slug="esim-fr-1-daily" buyNow="Buy now" details="Details" />);
    expect(html).toContain('<span data-web-only="" data-plan-buy="">Buy now</span>');
    expect(html).toContain('<span data-app-only="inline" hidden="" data-plan-details="">Details</span>');
  });

  it("is used on the plan cards and the related plans", () => {
    expect(source("components/plan-card.tsx")).toContain("<PlanBuyLabel slug={plan.slug}");
    expect(source("app/plans/[slug]/page.tsx")).toContain("<PlanBuyLabel slug={item.slug}");
  });
});
