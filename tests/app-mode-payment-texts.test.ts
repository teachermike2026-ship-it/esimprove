/**
 * Android app: the texts that replace card and USDT wording on the contact,
 * privacy-request, support, account-deletion, destination and legal pages.
 * The website keeps its own wording; the app gets the neutral one.
 * (The end-to-end check is tests/app-mode-payment-crawl.test.ts.)
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { APP_PAYMENTS_PAGE_NOTE } from "@/lib/legal-content/app-variants";

const LOCALES = ["en", "fr", "es", "ar"] as const;
const PAYMENT_WORDS =
  /whop|usdt|tether|crypto|cripto|\bbnb\b|bep-?20|binance|blockchain|\bvisa\b|master ?card|apple ?pay|google ?pay\b|wallet|portefeuille|monedero|billetera|\bcards?\b|\bcartes?\b|tarjetas?|بطاق|محفظ/i;

const KEYS = [
  "dest.faqDeliveryA",
  "contact.formBody",
  "contact.securityNote",
  "legal.privacyContactNote",
  "privacyRequest.notIncludeBody",
  "support.lead",
  "contact.messagePlaceholder",
  "privacyRequest.detailsPlaceholder",
  "support.messagePlaceholder",
] as const;

const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

describe("Android app texts without card or USDT wording", () => {
  for (const locale of LOCALES) {
    it(`${locale}: every app text exists and names no payment method; the website text is unchanged`, async () => {
      const dict = (await getDictionary(locale)) as Record<string, string>;
      for (const key of KEYS) {
        const app = dict[`appPlayOnly.${key}`];
        expect(app, `${locale} appPlayOnly.${key}`).toBeTruthy();
        expect(app, `${locale} appPlayOnly.${key}`).not.toMatch(PAYMENT_WORDS);
        // The website keeps its safety note / USDT detail.
        expect(dict[key], `${locale} ${key}`).toMatch(PAYMENT_WORDS);
      }
      expect(APP_PAYMENTS_PAGE_NOTE[locale]).toContain("Google Play");
      expect(APP_PAYMENTS_PAGE_NOTE[locale]).not.toMatch(PAYMENT_WORDS);
    });
  }

  it("the pages swap the texts in the app", () => {
    expect(source("app/contact/page.tsx")).toContain('app={t("appPlayOnly.contact.formBody")}');
    expect(source("app/contact/page.tsx")).toContain('app={t("appPlayOnly.contact.securityNote")}');
    expect(source("components/legal-document.tsx")).toContain('app={t("appPlayOnly.legal.privacyContactNote")}');
    expect(source("app/privacy/request/page.tsx")).toContain('app={t("appPlayOnly.privacyRequest.notIncludeBody")}');
    expect(source("app/portal/support/page.tsx")).toContain('app={t("appPlayOnly.support.lead")}');
    expect(source("app/destinations/[slug]/page.tsx")).toContain('appA: t("appPlayOnly.dest.faqDeliveryA")');
    expect(source("components/contact-form.tsx")).toContain('useAppAttributeText(t("contact.messagePlaceholder"), t("appPlayOnly.contact.messagePlaceholder"))');
    expect(source("components/privacy-request-form.tsx")).toContain('t("appPlayOnly.privacyRequest.detailsPlaceholder")');
    expect(source("components/support-forms.tsx")).toContain('t("appPlayOnly.support.messagePlaceholder")');
  });

  it("website-only payment parts are hidden in the app", () => {
    expect(source("app/delete-account/page.tsx")).toMatch(/<li data-app-purchase-ui="">\{t\("deleteAccount\.kept4"\)\}/);
    expect(source("components/order-detail.tsx")).toMatch(/aria-labelledby="order-crypto-title" data-app-purchase-ui=""/);
    expect(source("components/order-progress-tracker.tsx")).toMatch(/order-progress-actions" data-app-purchase-ui=""/);
    expect(source("app/legal/page.tsx")).toContain('document.path === LEGAL_DOC_PATHS.payments ? { "data-app-purchase-ui": "" }');
    expect(source("app/android-app.css")).toMatch(/html\[data-app-purchase="website_only"\] \[data-app-purchase-ui\]/);
    const legalPage = source("components/legal-page.tsx");
    expect(legalPage).toContain('docKey === "payments" ? APP_PAYMENTS_PAGE_NOTE[locale] : null');
    expect(legalPage).toContain('<div data-app-legal-web="">');
  });
});
