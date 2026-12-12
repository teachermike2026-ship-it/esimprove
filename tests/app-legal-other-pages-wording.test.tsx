/**
 * Inside the Android app (Google Play purchases) the Privacy policy, the eSIM
 * service terms, the Cookie policy, the Accessibility statement and the seller
 * information line must not describe the
 * website's payment methods: card, USDT, BNB Smart Chain, Whop, Apple Pay,
 * Google Pay. The website shows everything exactly as before.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LegalBody, LegalProfile } from "@/components/legal-content";
import { legalDoc, legalProfile, LEGAL_DOC_KEYS, type LegalBlock, type LegalDocKey } from "@/lib/legal-content";
import {
  APP_LEGAL_VARIANTS,
  APP_PROFILE_VARIANTS,
  appLegalVariants,
  appProfileVariants,
} from "@/lib/legal-content/app-variants";

const LOCALES = ["en", "fr", "es", "ar"] as const;
type Loc = (typeof LOCALES)[number];
const DOCS = ["privacy", "esim", "cookies", "accessibility"] as const;
const ctx = { email: "contact@example.test", ga4Configured: true };
const href = (p: string) => p;
const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

/** Website payment wording in the four languages ("carte SIM" / "SIM card" is not payment wording). */
const PAYMENT_WORDS =
  /whop|usdt|bep-?20|\bbnb\b|binance|crypto|cripto|blockchain|apple pay|google pay|wallet|portefeuille|monedero|billetera|\bcards?\b|\bcartes?\b|tarjeta|بطاق|محفظ|مشفر|البلوكتشين|بلوكتشين|\bgas\b|private keys?|recovery phrases?/i;
const SIM_CARD = /\b(cartes? SIM|SIM cards?|tarjetas? SIM)\b|بطاقات? SIM/gi;
const hasPaymentWords = (value: string) => PAYMENT_WORDS.test(value.replace(SIM_CARD, ""));

/** Paragraphs, list items and table rows (cells joined) by app-variant key. */
function passages(locale: Loc, key: LegalDocKey): Map<string, string | string[]> {
  const out = new Map<string, string | string[]>();
  for (const section of legalDoc(locale, key, ctx).sections) {
    section.blocks.forEach((block: LegalBlock, i) => {
      const base = `${section.id}:${i}`;
      if (typeof block === "string") out.set(base, block);
      else if ("ul" in block) block.ul.forEach((item, j) => out.set(`${base}.${j}`, item));
      else if ("ol" in block) block.ol.forEach((item, j) => out.set(`${base}.${j}`, item));
      else if ("table" in block) block.table.rows.forEach((row, r) => out.set(`${base}r${r}`, row));
    });
  }
  return out;
}

const renderBody = (locale: Loc, key: LegalDocKey, withVariants: boolean) =>
  renderToStaticMarkup(
    <LegalBody
      doc={legalDoc(locale, key, ctx)}
      email={ctx.email}
      href={href}
      contentsLabel="Contents"
      appVariants={withVariants ? appLegalVariants(key, locale) : undefined}
    />,
  );

const renderProfile = (locale: Loc, withVariants: boolean) =>
  renderToStaticMarkup(
    <LegalProfile
      profile={legalProfile(locale, ctx)}
      email={ctx.email}
      href={href}
      appVariants={withVariants ? appProfileVariants(locale) : undefined}
    />,
  );

const TAGS = "p|li|tr|dd";
const stripApp = (html: string) =>
  html
    .replace(new RegExp(`<(${TAGS}) data-app-legal-app="" hidden="">[\\s\\S]*?<\\/\\1>`, "g"), "")
    .replace(/ data-app-legal-web=""/g, "");
const appView = (html: string) =>
  html.replace(new RegExp(`<(${TAGS}) data-app-legal-web="">[\\s\\S]*?<\\/\\1>`, "g"), "").replace(/ hidden=""/g, "");
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

describe("every payment passage of the Privacy, eSIM, Cookie and Accessibility pages has app wording", () => {
  for (const locale of LOCALES) {
    for (const key of DOCS) {
      it(`${locale} ${key}`, () => {
        const variants = appLegalVariants(key, locale);
        const found = passages(locale, key);
        const missing = [...found]
          .filter(([, value]) => hasPaymentWords(Array.isArray(value) ? value.join(" ") : value))
          .map(([k]) => k)
          .filter((k) => !(k in variants));
        expect(missing).toEqual([]);
        for (const [variantKey, variant] of Object.entries(variants)) {
          const original = found.get(variantKey);
          expect(original, variantKey).toBeDefined();
          expect(hasPaymentWords(Array.isArray(original) ? original.join(" ") : original!), variantKey).toBe(true);
          if (variant === null) continue;
          // A table row is replaced by a row with the same number of cells; text by text.
          if (Array.isArray(original)) expect((variant as readonly string[]).length).toBe(original.length);
          else expect(typeof variant).toBe("string");
        }
      });
    }
  }

  it("the app wording itself has no payment words and no links", () => {
    for (const key of DOCS) {
      for (const variant of Object.values(APP_LEGAL_VARIANTS[key]!)) {
        if (variant === null) continue;
        for (const locale of LOCALES) {
          const value = variant[locale];
          const joined = Array.isArray(value) ? value.join(" ") : (value as string);
          expect(hasPaymentWords(joined)).toBe(false);
          expect(joined).not.toMatch(/\]\(|https?:|\/legal\/payments/);
        }
      }
    }
  });

  it("the payment terms page itself keeps no app wording (it is not linked in the app)", () => {
    for (const locale of LOCALES) expect(appLegalVariants("payments", locale)).toEqual({});
  });
});

describe("the website shows the Privacy, eSIM, Cookie and Accessibility pages exactly as before", () => {
  for (const locale of LOCALES) {
    for (const key of DOCS) {
      it(`${locale} ${key}: same markup once the app-only additions are removed`, () => {
        expect(stripApp(renderBody(locale, key, true))).toBe(renderBody(locale, key, false));
      });

      it(`${locale} ${key}: the app wording is always rendered with the hidden attribute`, () => {
        const tags = renderBody(locale, key, true).match(new RegExp(`<(${TAGS}) data-app-legal-app=""[^>]*>`, "g")) ?? [];
        expect(tags.length).toBeGreaterThan(0);
        for (const tag of tags) expect(tag).toContain('hidden=""');
      });
    }
  }
});

describe("seller information line", () => {
  const phrase: Record<Loc, string> = {
    en: "before card payments are enabled",
    fr: "avant l'activation des paiements par carte",
    es: "antes de activar los pagos con tarjeta",
    ar: "قبل تفعيل الدفع بالبطاقة",
  };

  for (const locale of LOCALES) {
    it(`${locale}: the website keeps the line unchanged; the app drops the card phrase`, () => {
      const row = legalProfile(locale, ctx).rows[2]!;
      expect(row[1]).toContain(phrase[locale]);
      const website = renderProfile(locale, false);
      const withApp = renderProfile(locale, true);
      expect(stripApp(withApp)).toBe(website);
      expect(withApp).toMatch(/<dd data-app-legal-app="" hidden="">/);
      const app = text(appView(withApp));
      expect(app).not.toContain(phrase[locale]);
      expect(hasPaymentWords(app)).toBe(false);
      expect(app).toContain(APP_PROFILE_VARIANTS[2]![locale]);
    });
  }

  it("only that row has app wording", () => {
    expect(Object.keys(APP_PROFILE_VARIANTS)).toEqual(["2"]);
  });
});

describe("what the app shows on every linked legal page", () => {
  const linked = LEGAL_DOC_KEYS.filter((key) => key !== "payments");
  for (const locale of LOCALES) {
    for (const key of linked) {
      it(`${locale} ${key}: no card, USDT, BNB, Whop, Apple Pay, Google Pay or crypto wording`, () => {
        const view = text(appView(renderBody(locale, key, true))) + " " + text(appView(renderProfile(locale, true)));
        const hit = view.replace(SIM_CARD, "").match(PAYMENT_WORDS);
        expect(hit?.[0] ?? null).toBeNull();
        expect(appView(renderBody(locale, key, true))).not.toContain("/legal/payments");
      });
    }
    for (const key of DOCS) {
      it(`${locale} ${key}: the app wording names Google Play`, () => {
        expect(text(appView(renderBody(locale, key, true)))).toContain("Google Play");
      });
    }
  }
});

describe("wiring", () => {
  const css = read("app/android-app-legal.css").replace(/\/\*[\s\S]*?\*\//g, "");

  it("table rows and the seller line are shown only with Google Play billing", () => {
    expect(css).toMatch(/html\[data-app-billing="play"\] tr\[data-app-legal-app\]\[hidden\] \{\s*display: table-row !important;\s*\}/);
    expect(css).toMatch(/html\[data-app-billing="play"\] dd\[data-app-legal-app\]\[hidden\] \{\s*display: block !important;\s*\}/);
  });

  it("the legal pages pass the seller line app wording", () => {
    expect(read("components/legal-page.tsx")).toContain("appVariants={appProfileVariants(locale)}");
  });
});
