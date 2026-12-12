/**
 * Inside the Android app (Google Play purchases) the Terms and the Refund
 * policy must not describe the website's payment methods: card, Apple Pay,
 * Google Pay, Whop, USDT/crypto. The website shows both documents exactly as
 * before.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LegalBody } from "@/components/legal-content";
import { legalDoc, LEGAL_DOC_KEYS, type LegalBlock, type LegalDocKey } from "@/lib/legal-content";
import { APP_LEGAL_VARIANTS, appLegalVariants } from "@/lib/legal-content/app-variants";

const LOCALES = ["en", "fr", "es", "ar"] as const;
const DOCS = ["terms", "refunds"] as const;
const ctx = { email: "contact@example.test", ga4Configured: false };
const href = (p: string) => p;
const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

/** Website payment wording in the four languages. */
const PAYMENT_WORDS =
  /whop|usdt|bep-?20|\bbnb\b|binance|crypto|cripto|blockchain|apple pay|google pay|wallet|portefeuille|monedero|billetera|\bcards?\b|\bcartes?\b|tarjeta|بطاق|محفظ|مشفر|البلوكتشين|\bgas\b/i;

/** Every paragraph and list item of a document, by its app-variant key. */
function passages(locale: (typeof LOCALES)[number], key: LegalDocKey): Map<string, string> {
  const out = new Map<string, string>();
  for (const section of legalDoc(locale, key, ctx).sections) {
    section.blocks.forEach((block: LegalBlock, i) => {
      const base = `${section.id}:${i}`;
      if (typeof block === "string") out.set(base, block);
      else if ("ul" in block) block.ul.forEach((item, j) => out.set(`${base}.${j}`, item));
      else if ("ol" in block) block.ol.forEach((item, j) => out.set(`${base}.${j}`, item));
    });
  }
  return out;
}

function render(locale: (typeof LOCALES)[number], key: LegalDocKey, withVariants: boolean): string {
  return renderToStaticMarkup(
    <LegalBody
      doc={legalDoc(locale, key, ctx)}
      email={ctx.email}
      href={href}
      contentsLabel="Contents"
      appVariants={withVariants ? appLegalVariants(key, locale) : undefined}
    />,
  );
}

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

describe("every payment passage of the Terms and Refund policy has app wording", () => {
  for (const locale of LOCALES) {
    for (const key of DOCS) {
      it(`${locale} ${key}: each passage naming a website payment method is replaced or hidden in the app`, () => {
        const variants = APP_LEGAL_VARIANTS[key]!;
        for (const [variantKey, passage] of passages(locale, key)) {
          if (PAYMENT_WORDS.test(passage)) expect(variants, `${locale} ${key} ${variantKey}: ${passage}`).toHaveProperty([variantKey]);
        }
      });

      it(`${locale} ${key}: every app variant points at an existing payment passage`, () => {
        const all = passages(locale, key);
        for (const variantKey of Object.keys(APP_LEGAL_VARIANTS[key]!)) {
          expect(all.has(variantKey), variantKey).toBe(true);
          expect(all.get(variantKey)!).toMatch(PAYMENT_WORDS);
        }
      });
    }
  }

  it("the app wording exists in all four languages and names no website payment method", () => {
    for (const key of DOCS) {
      for (const [variantKey, variant] of Object.entries(APP_LEGAL_VARIANTS[key]!)) {
        if (variant === null) continue;
        for (const locale of LOCALES) {
          expect(variant[locale], `${key} ${variantKey} ${locale}`).toBeTruthy();
          expect(variant[locale], `${key} ${variantKey} ${locale}`).not.toMatch(PAYMENT_WORDS);
          expect(variant[locale]).not.toMatch(/\]\(|https?:|\/legal\/payments/);
        }
      }
    }
  });

  it("only the Terms and the Refund policy change", () => {
    for (const key of LEGAL_DOC_KEYS) {
      if (["terms", "refunds", "privacy", "esim", "cookies", "accessibility"].includes(key)) continue;
      for (const locale of LOCALES) expect(appLegalVariants(key, locale)).toEqual({});
    }
  });
});

describe("the website shows the documents exactly as before", () => {
  for (const locale of LOCALES) {
    for (const key of DOCS) {
      it(`${locale} ${key}: same markup once the app-only additions are removed`, () => {
        const before = render(locale, key, false);
        const after = render(locale, key, true)
          .replace(/<(p|li) data-app-legal-app="" hidden="">[\s\S]*?<\/\1>/g, "")
          .replace(/ data-app-legal-web=""/g, "");
        expect(after).toBe(before);
      });

      it(`${locale} ${key}: the app wording is always rendered with the hidden attribute`, () => {
        const html = render(locale, key, true);
        const appTags = html.match(/<(p|li) data-app-legal-app=""[^>]*>/g) ?? [];
        expect(appTags.length).toBeGreaterThan(0);
        for (const tag of appTags) expect(tag).toContain('hidden=""');
      });
    }
  }
});

describe("what the app shows", () => {
  for (const locale of LOCALES) {
    for (const key of DOCS) {
      it(`${locale} ${key}: no card, Apple Pay, Google Pay, Whop or USDT/crypto wording is left`, () => {
        const appView = render(locale, key, true)
          .replace(/<(p|li) data-app-legal-web="">[\s\S]*?<\/\1>/g, "")
          .replace(/ hidden=""/g, "");
        expect(text(appView)).not.toMatch(PAYMENT_WORDS);
        expect(appView).not.toContain("/legal/payments");
        expect(text(appView)).toContain("Google Play");
      });
    }
  }
});

describe("wiring", () => {
  const css = read("app/android-app-legal.css").replace(/\/\*[\s\S]*?\*\//g, "");

  it("hides the website text only in app tabs, and shows the app wording only with Google Play billing", () => {
    expect(css).toMatch(/html\[data-app-purchase="website_only"\] \[data-app-legal-web\] \{\s*display: none !important;\s*\}/);
    expect(css).toMatch(/html\[data-app-billing="play"\] p\[data-app-legal-app\]\[hidden\] \{\s*display: block !important;\s*\}/);
    expect(css).toMatch(/html\[data-app-billing="play"\] li\[data-app-legal-app\]\[hidden\] \{\s*display: list-item !important;\s*\}/);
    for (const selector of css.split("{").slice(0, -1).map((part) => part.split("}").pop()!.trim())) {
      expect(selector).toMatch(/^html\[data-app-(purchase="website_only"|billing="play")\] /);
    }
  });

  it("the stylesheet is loaded and the legal pages pass the app wording", () => {
    expect(read("app/layout.tsx")).toContain('import "./android-app-legal.css";');
    expect(read("components/legal-page.tsx")).toContain("appVariants={appLegalVariants(docKey, locale)}");
  });
});
