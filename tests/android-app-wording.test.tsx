/**
 * Android app (website_only): the home page has no "Your eSIMs" hub, and text
 * that talks about buying shows a neutral variant inside the app only. Mocks
 * only: no network, database or payment provider.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

import { AppText } from "@/components/app-text";
import { SiteChrome } from "@/components/site-chrome";
import { getDictionary } from "@/lib/i18n/dictionaries";

const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");
const css = source("app/android-app.css").replace(/\/\*[\s\S]*?\*\//g, "");
const BUYING = /\b(buy|buying|bought|purchase|purchasing|purchased|checkout|check out|cart|order now|paying)\b/i;

describe("home page inside the app", () => {
  it("no longer renders the Your eSIMs hub", () => {
    const html = renderToStaticMarkup(
      <SiteChrome header={<header />} footer={<footer />}>
        <section className="es-hero">hero</section>
      </SiteChrome>,
    );
    expect(html).not.toContain("app-hub");
    // The page content (the hero) is the first thing inside <main>.
    expect(html).toMatch(/<main[^>]*><section class="es-hero">/);
    expect(source("components/android-app-context.tsx")).not.toContain("AppHub");
    expect(css).not.toContain(".app-hub");
  });
});

describe("AppText", () => {
  it("renders the website text visibly and the app text hidden", () => {
    const html = renderToStaticMarkup(<AppText web="Before buying" app="Before installing" />);
    expect(html).toBe('<span data-app-web-text="">Before buying</span><span data-app-text="" hidden="">Before installing</span>');
  });

  it("swaps them only under the website_only app attribute", () => {
    expect(css).toMatch(/html\[data-app-purchase="website_only"\] \[data-app-web-text\] \{\s*display: none !important;/);
    expect(css).toMatch(/html\[data-app-purchase="website_only"\] \[data-app-text\]\[hidden\] \{\s*display: inline !important;/);
    // No unscoped rule touches either span, so a normal browser keeps the original text.
    for (const [, selectors] of css.matchAll(/([^{}]+)\{[^}]*\}/g)) {
      for (const selector of selectors.split(",").map((s) => s.trim())) {
        if (/data-app-(web-)?text/.test(selector)) expect(selector).toMatch(/^html\[data-app-purchase="website_only"\] /);
      }
    }
  });
});

describe("neutral app wording", () => {
  const en = getDictionary("en") as Record<string, string>;
  const appKeys = Object.keys(en).filter((k) => k.startsWith("appText."));

  it("has an app variant for each buying string the app can show", () => {
    expect(appKeys.sort()).toEqual(
      [
        "appText.about.howBody",
        "appText.catalog.activateWithin",
        "appText.catalog.coverageNote",
        "appText.catalog.installIncluded",
        "appText.compatibility.illustrativeNote",
        "appText.compatibility.unlockedBody",
        "appText.compatibility.verifyTitle",
        "appText.consent.necessaryBody",
        "appText.dest.faqActivationWindow",
        "appText.dest.faqDeviceA",
        "appText.dest.faqPriceA",
        "appText.faq.a10",
        "appText.faq.a3",
        "appText.faq.a5",
        "appText.faq.a6",
        "appText.oauth.error.failed",
        "appText.oauth.error.unavailable",
        "appText.plan.faqActivationA",
        "appText.plan.faqActivationQ",
      ].sort(),
    );
  });

  it("never mentions buying in the English app variants", () => {
    for (const key of appKeys) expect(en[key], key).not.toMatch(BUYING);
  });

  it("uses the wording the owner asked for on the compatibility checker", () => {
    expect(en["appText.compatibility.verifyTitle"]).toBe(
      "Before installing, confirm eSIM support with the manufacturer and check that the device is carrier-unlocked.",
    );
    expect(en["appText.compatibility.illustrativeNote"]).toMatch(/before setting up an eSIM\.$/);
    expect(en["appText.compatibility.unlockedBody"]).toMatch(/before setting up an eSIM\.$/);
  });

  it("is translated in all four languages and keeps the same placeholders", () => {
    for (const locale of ["es", "fr", "ar"] as const) {
      const dict = getDictionary(locale) as Record<string, string>;
      for (const key of appKeys) {
        expect(dict[key], `${locale} ${key}`).toBeTruthy();
        expect(dict[key], `${locale} ${key} must be translated`).not.toBe(en[key]);
        const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
        expect(placeholders(dict[key]), `${locale} ${key}`).toEqual(placeholders(en[key]));
      }
    }
  });

  it("keeps the original website text for normal browsers", () => {
    // The web strings are unchanged and still rendered next to the app variant.
    expect(en["compatibility.verifyTitle"]).toMatch(/^Before buying,/);
    expect(source("components/compatibility-checker.tsx")).toContain(
      'web={t("compatibility.verifyTitle")} app={t("appText.compatibility.verifyTitle")}',
    );
  });

  it("hides the lines that only make sense when buying", () => {
    expect(source("app/register/page.tsx")).toMatch(/<li data-app-purchase-ui="">\s*<UserIcon className="inline-icon" \/> \{t\("auth\.guestCheckout"\)\}/);
    expect(source("app/about/page.tsx")).toMatch(/data-app-purchase-ui="">\s*<span className="es-static-icon">\s*<ShieldIcon \/>\s*<\/span>\s*<h3>\{t\("about\.checkoutTitle"\)\}/);
    expect(source("app/legal/faq/page.tsx")).toMatch(/question: "How do I buy an eSIM\?",\s*appHidden: true/);
  });
});

describe("compatibility disclaimer", () => {
  it("stacks into one column on phone width, in both modes", () => {
    expect(source("app/compatibility/page.tsx")).toContain('className="callout callout-warning compat-disclaimer"');
    const globals = source("app/globals.css");
    expect(globals).toMatch(/@media \(max-width: 760px\) \{\s*\.compat-disclaimer \{\s*flex-direction: column;/);
  });
});
