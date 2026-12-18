import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "@/components/i18n-provider";
import { TrustpilotScript, TrustpilotWidget } from "@/components/trustpilot";
import { locales } from "@/lib/i18n/config";
import { en } from "@/lib/i18n/dictionaries/en";
import { buildContentSecurityPolicy } from "@/lib/security-headers";
import { isTrustpilotImpression, trustpilotLocale, TRUSTPILOT_SCRIPT_SRC } from "@/lib/trustpilot";

const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8").replace(/\r\n/g, "\n");
const count = (text: string, part: string) => text.split(part).length - 1;
const directive = (csp: string, name: string) => csp.split("; ").find((part) => part.startsWith(`${name} `)) ?? "";
const EXPECTED_LOCALES = { en: "en-US", es: "es-ES", fr: "fr-FR", ar: "en-US" } as const;

describe("Trustpilot Review Collector", () => {
  it("uses the page language, and English on Arabic pages", () => {
    for (const locale of locales) {
      expect(trustpilotLocale(locale)).toBe(EXPECTED_LOCALES[locale]);
      const html = renderToStaticMarkup(
        <I18nProvider locale={locale} dir={locale === "ar" ? "rtl" : "ltr"} dictionary={en}>
          <TrustpilotWidget />
        </I18nProvider>,
      );
      expect(html).toContain(`data-locale="${EXPECTED_LOCALES[locale]}"`);
      expect(html).toContain('data-template-id="56278e9abfbbba0bdcd568bc"');
      expect(html).toContain('data-businessunit-id="6b2368f8ae9b32f32eae590f"');
      expect(html).toContain('data-style-height="52px"');
      // Reserved height, hidden in the app, link kept as a fallback.
      expect(html).toContain("min-height:52px");
      expect(html).toContain('data-web-only=""');
      expect(html).toContain(
        '<a href="https://www.trustpilot.com/review/esimprove.com" target="_blank" rel="noopener">Trustpilot</a>',
      );
    }
  });

  it("is on the home page, in the footer and on the paid order page", () => {
    const home = source("app/page.tsx");
    expect(count(home, "<TrustpilotWidget")).toBe(1);
    expect(home.indexOf("<TrustpilotWidget")).toBeGreaterThan(home.indexOf('className="es-reviews"'));
    expect(home.indexOf("<TrustpilotWidget")).toBeLessThan(home.indexOf('className="es-faq"'));
    expect(count(source("components/site-footer.tsx"), "<TrustpilotWidget")).toBe(1);
    expect(source("app/checkout/success/page.tsx")).toContain("{paid ? <TrustpilotWidget");
  });

  it("loads the script once, over https, async, and only outside the app", () => {
    expect(TRUSTPILOT_SCRIPT_SRC).toBe("https://widget.trustpilot.com/bootstrap/v5/tp.widget.bootstrap.min.js");
    expect(count(source("app/layout.tsx"), "<TrustpilotScript />")).toBe(1);
    const component = source("components/trustpilot.tsx");
    expect(component).toContain("if (readAppSessionAfterCheck() !== false) return;");
    expect(component).toContain("if (document.getElementById(TRUSTPILOT_SCRIPT_ID)) return;");
    expect(component).toContain("script.async = true;");
    // Nothing in the HTML the app also receives.
    expect(renderToStaticMarkup(<TrustpilotScript />)).toBe("");
    expect(source("app/android-app-simple.css")).toMatch(
      /html\[data-android-app="1"\] \[data-web-only\] \{\s*display: none !important;/,
    );
  });

  it("keeps page addresses (order and reset tokens) from Trustpilot", () => {
    const origin = "https://widget.trustpilot.com";
    expect(isTrustpilotImpression(origin, JSON.stringify({ command: "impression", widgetId: 0.5 }))).toBe(true);
    expect(isTrustpilotImpression(origin, { command: "impression" })).toBe(true);
    // Everything else passes: the widget's own messages and other senders.
    expect(isTrustpilotImpression(origin, JSON.stringify({ command: "resize-height", height: 52 }))).toBe(false);
    expect(isTrustpilotImpression(origin, "not json")).toBe(false);
    expect(isTrustpilotImpression(origin, null)).toBe(false);
    expect(isTrustpilotImpression("https://whop.com", JSON.stringify({ command: "impression" }))).toBe(false);
    const component = source("components/trustpilot.tsx");
    expect(component.indexOf('addEventListener("message", dropImpression, true)')).toBeLessThan(
      component.indexOf("    load();\n"),
    );
  });

  it("adds no review or rating markup", () => {
    for (const path of ["components/trustpilot.tsx", "lib/trustpilot.ts"]) {
      expect(source(path)).not.toMatch(/ld\+json|AggregateRating|schema\.org|itemprop/i);
    }
  });
});

describe("security policy for the widget", () => {
  const origin = "https://widget.trustpilot.com";

  it("allows only the widget host, for the script and the iframe", () => {
    const csp = buildContentSecurityPolicy({ nonce: "abc", trustpilot: true });
    expect(directive(csp, "script-src")).toContain(origin);
    expect(directive(csp, "frame-src")).toBe(`frame-src ${origin}`);
    expect(count(csp, "trustpilot")).toBe(2);
    expect(buildContentSecurityPolicy({ nonce: "abc" })).not.toContain("trustpilot");
  });

  it("keeps the card payment sources next to it on checkout", () => {
    const frames = directive(
      buildContentSecurityPolicy({ nonce: "abc", trustpilot: true, whopElements: "production" }),
      "frame-src",
    );
    expect(frames).toContain("https://cdn.whop.com");
    expect(frames).toContain(origin);
  });

  it("is on for the storefront and off for the admin", async () => {
    const { proxy } = await import("@/proxy");
    const policy = async (path: string) =>
      (await proxy(new NextRequest(`http://localhost:3000${path}`))).headers.get("content-security-policy") ?? "";
    for (const path of ["/", "/fr", "/ar/destinations", "/checkout/success"]) {
      expect(directive(await policy(path), "frame-src"), path).toContain(origin);
    }
    for (const path of ["/admin", "/admin/orders", "/fr/admin"]) {
      expect(await policy(path), path).not.toContain("trustpilot");
    }
  });
});
