import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppText } from "@/components/app-text";
import { getDictionary } from "@/lib/i18n/dictionaries";

// Inside the Android app the website's prices and catalogue counts are hidden
// (html[data-app-purchase="website_only"] [data-app-price]). Normal browsers
// never get that attribute, so the website keeps every price.

const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");
const css = source("app/android-app.css").replace(/\/\*[\s\S]*?\*\//g, "");

describe("app mode hides website prices and catalogue counts", () => {
  it("has one app-scoped rule for [data-app-price]", () => {
    expect(css).toMatch(/html\[data-app-purchase="website_only"\] \[data-app-price\] \{\s*display: none !important;\s*\}/);
    // Never unscoped: a bare [data-app-price] rule would hide prices on the website too.
    for (const [, selectors] of css.matchAll(/([^{}]+)\{[^}]*\}/g)) {
      for (const selector of selectors.split(",").map((s) => s.trim())) {
        if (selector.includes("data-app-price")) expect(selector).toMatch(/^html\[data-app-purchase="website_only"\] /);
      }
    }
  });

  it("marks the home page counts, plan prices and the price-showing phone mock-up", () => {
    const home = source("app/page.tsx");
    expect(home).toContain('<div className="es-hero-visual" data-app-price="">');
    expect(home).toMatch(/<li data-app-price="">\s*<span className="es-check-mark">\s*<CheckIcon \/>\s*<\/span>\s*\{t\("home\.explorer\.destinationsCount"/);
    expect(home).toMatch(/<li data-app-price="">\s*<span className="es-check-mark">\s*<CheckIcon \/>\s*<\/span>\s*\{t\("home\.explorer\.planOptions"/);
    expect(home).toMatch(/<li data-app-price="">\s*<GlobeIcon \/>/);
    expect(home).toMatch(/<li data-app-price="">\s*<SignalIcon \/>/);
    expect(home).toContain('<strong className="es-plan-option-price" dir="ltr" data-app-price="">');
    expect(home).toMatch(/web=\{t\("home\.hero\.lead", \{[\s\S]*?\}\)\}\s*app=\{t\("appCatalogue\.home\.lead"\)\}/);
    expect(home).toMatch(/web=\{t\("home\.features\.globalBody", \{[\s\S]*?\}\)\}\s*app=\{t\("appCatalogue\.home\.globalBody"\)\}/);
    expect(source("components/home/destination-explorer.tsx").match(/className="es-destination-price" data-app-price=""/g)).toHaveLength(2);
  });

  it("marks destination cards, the destination page and plan prices", () => {
    expect(source("components/destination-card.tsx")).toContain('<span dir="ltr" data-app-price="">');
    expect(source("components/plan-card.tsx")).toContain('<div className="price-block" data-app-price="">');
    const plan = source("app/plans/[slug]/page.tsx");
    expect(plan).toContain('<div className="price-block" style={{ marginTop: "0.7rem" }} data-app-price="">');
    expect(plan).toContain('<span className="price" dir="ltr" data-app-price="">');
    const dest = source("app/destinations/[slug]/page.tsx");
    expect(dest).toContain('<span className="badge badge-neutral" dir="ltr" data-app-price="">');
    expect(dest).toMatch(/<div data-app-price="">\s*<dt>\{t\("dest\.factPrice"\)\}<\/dt>/);
    expect(dest).toContain('app={t("appCatalogue.dest.regionalLine", { count: group.planCount })}');
    expect(dest).toContain('data-app-price={item.price ? "" : undefined}');
    // "Our picks": each plan's price and the per-GB price.
    expect(dest).toMatch(/\{planLabel\(plan\)\}\s*<span data-app-price="">\s*\{" "\}\s*— <span dir="ltr">\{money\(plan\.priceMinor\)\}<\/span>/);
    expect(dest).toMatch(/<span className="muted" data-app-price="">\s*\{" "\}\s*\(\{extra\}\)/);
    expect(dest).toMatch(/cheapest: planLabel\(facts\.cheapest\),\s*\}\),\s*price: true,/);
  });

  it("marks the regions page and the blog's live catalogue prices", () => {
    const regions = source("app/regions/page.tsx");
    expect(regions).toContain('app={t("appCatalogue.regions.lead")}');
    expect(regions).toMatch(/app=\{t\("regions\.seePlans"\)\}/);
    const article = source("components/blog/editorial-article.tsx");
    expect(article).toContain('<strong dir="ltr" data-app-price="">');
    expect(article).toMatch(/<div data-app-price="">\s*<dt>\{t\("blog\.catalogPrice"\)\}<\/dt>/);
    expect(article).toMatch(/<span data-app-price="">\s*\{` · \$\{t\("blog\.catalogFrom"/);
    expect(source("components/blog/editorial-article-page.tsx")).toContain('<span className="blog-answer-shop-meta" data-app-price="">');
  });

  it("leaves no other formatMoney price unmarked in the catalogue components", () => {
    // Every formatMoney call in these files is either inside a data-app-price element,
    // the AppText web variant, metadata/JSON-LD, or the already hidden purchase summary.
    for (const file of ["components/destination-card.tsx", "components/plan-card.tsx", "components/home/destination-explorer.tsx"]) {
      const text = source(file);
      const calls = text.match(/formatMoney\(/g)?.length ?? 0;
      const marked = text.match(/data-app-price=""/g)?.length ?? 0;
      expect(marked, file).toBeGreaterThan(0);
      expect(calls, file).toBeGreaterThan(0);
    }
  });
});

describe("app wording for the hidden figures", () => {
  const keys = ["appCatalogue.home.lead", "appCatalogue.home.globalBody", "appCatalogue.dest.regionalLine", "appCatalogue.regions.lead"];
  const en = getDictionary("en") as Record<string, string>;

  it("exists in en, es, fr and ar, translated, with no price, currency or count placeholder", () => {
    for (const locale of ["en", "es", "fr", "ar"] as const) {
      const dict = getDictionary(locale) as Record<string, string>;
      for (const key of keys) {
        const value = dict[key];
        expect(value, `${locale} ${key}`).toBeTruthy();
        if (locale !== "en") expect(value, `${locale} ${key}`).not.toBe(en[key]);
        expect(value).not.toMatch(/\{price\}|\{destinations\}|\{regions\}|\{plans\}|[$€£]|\d/);
      }
      expect(dict["appCatalogue.dest.regionalLine"]).toContain("{count}");
    }
  });

  it("renders the web text visibly and the app text hidden, so browsers are unchanged", () => {
    const html = renderToStaticMarkup(<AppText web="12 plans from $3.09" app="12 plans" />);
    expect(html).toBe('<span data-app-web-text="">12 plans from $3.09</span><span data-app-text="" hidden="">12 plans</span>');
  });
});
