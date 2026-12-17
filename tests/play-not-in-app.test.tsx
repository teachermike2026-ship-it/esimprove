/**
 * Android app, play_billing mode: plans without a Google Play product show a
 * neutral note instead of a price or buy button. Normal browsers are unchanged.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "@/components/i18n-provider";
import { PlayBillingBuy, PlayBillingNotInApp } from "@/components/play-billing-buy";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { isInPlayCatalogue, playCatalogueProductIds } from "@/lib/play-billing/play-catalogue";
import { playProductIdForSlug } from "@/lib/play-billing/products";

const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");
const LOCALES = ["en", "es", "fr", "ar"] as const;

const render = (node: React.ReactNode, locale: (typeof LOCALES)[number] = "en") =>
  renderToStaticMarkup(
    <I18nProvider locale={locale} dir={locale === "ar" ? "rtl" : "ltr"} dictionary={getDictionary(locale)}>
      {node}
    </I18nProvider>,
  );

describe("Play catalogue list", () => {
  it("holds the 953 product IDs written by play:select", () => {
    expect(playCatalogueProductIds().size).toBe(953);
  });

  it("contains top-ranked plans and leaves out the others", () => {
    expect(isInPlayCatalogue(playProductIdForSlug("esim-fr-3-15")!)).toBe(true);
    expect(isInPlayCatalogue(playProductIdForSlug("esim-es-5-30")!)).toBe(true);
    expect(isInPlayCatalogue(playProductIdForSlug("esim-ad-1-7")!)).toBe(false);
    expect(isInPlayCatalogue(playProductIdForSlug("esim-eu-30-1-7")!)).toBe(false);
  });
});

describe("note for plans not in the app", () => {
  it("renders nothing in a normal browser (server render, before the app check)", () => {
    for (const locale of LOCALES) expect(render(<PlayBillingNotInApp />, locale)).toBe("");
  });

  it("does not change the buy component for plans in the list", () => {
    expect(render(<PlayBillingBuy productId="esim_fr_3_30" />)).toBe("");
  });

  it("has the neutral sentence in en, es, fr and ar, without price, link or website", () => {
    const expected = {
      en: "This plan isn’t available in the app yet.",
      es: "Este plan aún no está disponible en la app.",
      fr: "Ce forfait n’est pas encore disponible dans l’app.",
      ar: "هذه الخطة غير متاحة في التطبيق بعد.",
    } as const;
    for (const locale of LOCALES) {
      const text = (getDictionary(locale) as Record<string, string>)["appCatalogue.notInApp"];
      expect(text).toBe(expected[locale]);
      expect(text).not.toMatch(/https?:|www\.|\.com|website|web|sitio|site|موقع|\$|€|\d/i);
    }
  });

  it("shows only inside the app in play_billing mode, as text with no link or button", () => {
    const component = source("components/play-billing-buy.tsx");
    const start = component.indexOf("export function PlayBillingNotInApp");
    const body = component.slice(start, component.indexOf("\n}\n", start));
    expect(body).toContain("isAndroidAppSession()");
    expect(body).toContain('getAttribute(PLAY_BILLING_ATTRIBUTE) === "play"');
    expect(body).toContain('t("appCatalogue.notInApp")');
    expect(body).not.toMatch(/<a\b|href|<button|<Link|price/i);
  });
});

describe("plan page wiring", () => {
  const page = source("app/plans/[slug]/page.tsx");

  it("looks the plan up in the Play catalogue list", () => {
    expect(page).toContain('import { isInPlayCatalogue } from "@/lib/play-billing/play-catalogue";');
    expect(page).toContain('const playId = !demo && androidPurchaseMode() === "play_billing" ? playProductIdForSlug(plan.slug) : null;');
    expect(page).toContain("const playProductId = playId && isInPlayCatalogue(playId) ? playId : null;");
  });

  it("shows the Google Play buy component only for listed plans, and the note otherwise", () => {
    expect(page).toContain("{playProductId ? <PlayBillingBuy productId={playProductId} /> : null}");
    expect(page).toContain("const playNotInApp = playMode && !playProductId;");
    expect(page).toContain("{playNotInApp ? <PlayBillingNotInApp /> : null}");
  });

  it("only in play_billing mode and never for the demo", () => {
    expect(page).toContain('const playMode = !demo && androidPurchaseMode() === "play_billing";');
  });
});
