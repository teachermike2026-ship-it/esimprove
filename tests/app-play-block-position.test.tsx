/**
 * Android app, play_billing mode: on a plan page the Google Play price and
 * "Buy with Google Play" button (or, for plans outside the 1,000 list, the
 * "not available in the app yet" note) sit right under the Data / Validity /
 * Coverage cards and before the coverage / fair-use note, not at the bottom
 * after the FAQ. They are rendered once, and render nothing in a normal
 * browser, so the website plan page is unchanged.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { I18nProvider } from "@/components/i18n-provider";
import { PlayBillingBuy, PlayBillingNotInApp } from "@/components/play-billing-buy";
import { getDictionary } from "@/lib/i18n/dictionaries";

const page = readFileSync(path.join(process.cwd(), "app/plans/[slug]/page.tsx"), "utf8").replace(/\r\n/g, "\n");
const LOCALES = ["en", "fr", "es", "ar"] as const;

const count = (needle: string) => page.split(needle).length - 1;
const at = (needle: string) => {
  const index = page.indexOf(needle);
  expect(index, needle).toBeGreaterThanOrEqual(0);
  return index;
};

describe("plan page: Google Play block placement in the app", () => {
  it("renders the buy block and the not-in-app note exactly once", () => {
    expect(count("<PlayBillingBuy ")).toBe(1);
    expect(count("<PlayBillingNotInApp ")).toBe(1);
  });

  it("puts them after the Data / Validity / Coverage cards and before the coverage note", () => {
    const stats = at('className="plan-detail-stats"');
    const coverageLabel = at('t("catalog.coverageLabel")');
    const buy = at("<PlayBillingBuy ");
    const note = at("<PlayBillingNotInApp ");
    const coverageNote = at('t("catalog.coverageNote")');
    expect(stats).toBeLessThan(coverageLabel);
    for (const block of [buy, note]) {
      expect(block).toBeGreaterThan(coverageLabel);
      expect(block).toBeLessThan(coverageNote);
    }
  });

  it("puts them before what the plan includes, before you install and the FAQ", () => {
    const buy = at("<PlayBillingBuy ");
    for (const later of ['aria-labelledby="plan-included"', 'aria-labelledby="plan-before"', 'aria-labelledby="plan-faqs"']) {
      expect(buy).toBeLessThan(at(later));
    }
  });

  it("keeps them inside the plan card, not in the summary sidebar at the bottom", () => {
    const planCard = at("<section className={`card plan-detail");
    const planCardEnd = page.indexOf("</section>", planCard);
    const aside = at('<aside className="checkout-sidebar"');
    for (const block of [at("<PlayBillingBuy "), at("<PlayBillingNotInApp ")]) {
      expect(block).toBeGreaterThan(planCard);
      expect(block).toBeLessThan(planCardEnd);
      expect(block).toBeLessThan(aside);
    }
    // The website's summary card (cart buttons, payment row) stays where it was.
    expect(page.slice(aside)).toContain("addToCartAction");
    expect(page.slice(aside)).toContain('t("catalog.paymentValue")');
  });

  for (const locale of LOCALES) {
    it(`${locale}: both render nothing outside the app, so the website markup is unchanged`, () => {
      const html = renderToStaticMarkup(
        <I18nProvider locale={locale} dir={locale === "ar" ? "rtl" : "ltr"} dictionary={getDictionary(locale)}>
          <PlayBillingBuy productId="esim_fr_1_7" />
          <PlayBillingNotInApp />
        </I18nProvider>,
      );
      expect(html).toBe("");
    });
  }
});
