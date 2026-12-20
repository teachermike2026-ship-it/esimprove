/** AI-search fixes of 19 December 2026: one set of facts per page, sources, diagrams, team author, no country line. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { DatabaseHandle } from "@/lib/db/client";
import { makeTestDb } from "./helpers/db";
import { AppPart, WebsiteFactsOnly } from "@/components/app-part";
import { PlayCount } from "@/components/app-play-list";
import { AppText } from "@/components/app-text";
import { ArticleDiagram } from "@/components/blog/article-diagram";
import { CountryPriceTable } from "@/components/blog/country-price-table";
import { travelGuideJsonLd } from "@/components/blog/travel-guide-page";
import { EDITORIAL_ARTICLES } from "@/lib/editorial";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { createTranslator } from "@/lib/i18n/translate";
import { buildLlmsFullTxt, buildLlmsTxt } from "@/lib/llms-txt";
import { buildArticleJsonLd, loadSeoSettings } from "@/lib/seo";
import { TRAVEL_GUIDES } from "@/lib/travel-guides";
import { TRAVEL_GUIDE_REFERENCES } from "@/lib/travel-guides/references";

vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

describe("website facts only", () => {
  const parts = (
    <>
      <PlayCount web="19 plans" app="4 plans" />
      <AppText web="website words" app="app words" />
      <AppPart>app list</AppPart>
    </>
  );

  it("leaves the app's facts out of the server HTML, for every visitor", () => {
    const html = renderToStaticMarkup(<WebsiteFactsOnly>{parts}</WebsiteFactsOnly>);
    expect(html).toContain("19 plans");
    expect(html).toContain("website words");
    expect(html).not.toMatch(/4 plans|app words|app list/);
    // The app's slots stay, so the app can fill them.
    expect(html).toContain('data-play-only="inline"');
    expect(html).toContain("data-app-text");
  });

  it("changes nothing elsewhere", () => {
    expect(renderToStaticMarkup(parts)).toContain("4 plans");
  });

  it("is used on the home, destination and About pages", () => {
    for (const file of ["app/page.tsx", "app/destinations/[slug]/page.tsx", "app/about/page.tsx"]) {
      expect(source(file), file).toContain("<WebsiteFactsOnly>");
    }
  });
});

describe("guides", () => {
  it("every travel guide lists at least three https sources, also in its markup", () => {
    for (const guide of TRAVEL_GUIDES) {
      const references = TRAVEL_GUIDE_REFERENCES[guide.slug] ?? [];
      expect(references.length, guide.slug).toBeGreaterThanOrEqual(3);
      for (const { url } of references) expect(url).toMatch(/^https:\/\//);
      expect(JSON.parse(travelGuideJsonLd(guide))["@graph"][0].citation).toEqual(references.map((item) => item.url));
    }
  });

  it("every guide has a picture that exists, with a description", () => {
    for (const { slug } of [...TRAVEL_GUIDES, ...EDITORIAL_ARTICLES]) {
      const html = renderToStaticMarkup(<ArticleDiagram slug={slug} />);
      const src = /src="([^"]+)"/.exec(html)![1]!;
      expect(existsSync(path.join(process.cwd(), "public", src)), slug).toBe(true);
      expect(/alt="([^"]+)"/.exec(html)![1]!.length).toBeGreaterThan(60);
    }
  });
});

describe("catalogue and author", () => {
  let handle: DatabaseHandle;
  beforeAll(async () => {
    handle = await makeTestDb();
  }, 180_000);
  afterAll(async () => handle.close());

  it("llms files do not say which country the operator is from", async () => {
    for (const text of [await buildLlmsTxt(handle.db, "https://esimprove.com"), await buildLlmsFullTxt(handle.db, "https://esimprove.com")]) {
      expect(text).not.toMatch(/operator from|Seller:/);
      expect(text).toContain("- Contact: ");
    }
  });

  it("a country article gets a live price table, hidden in the app", async () => {
    const t = createTranslator(getDictionary("en"));
    const render = async (slug: string) =>
      renderToStaticMarkup(<>{await CountryPriceTable({ db: handle.db, slug, t, href: (p) => p, locale: "en" })}</>);
    const html = await render("france");
    expect(html).toContain("<table");
    expect(html).toMatch(/^<section data-app-price=""/);
    expect(await render("no-such-country")).toBe("");
  });

  it("the team is an Organization author; a named person stays a Person", async () => {
    const settings = await loadSeoSettings(handle.db);
    const base = { title: "a", description: "b", url: "https://esimprove.com/blog/a", authorName: "N" };
    expect(JSON.parse(buildArticleJsonLd(settings, base)).author["@type"]).toBe("Person");
    expect(JSON.parse(buildArticleJsonLd(settings, { ...base, authorTeamUrl: "https://esimprove.com/about" })).author).toEqual({
      "@type": "Organization",
      name: "N",
      url: "https://esimprove.com/about",
    });
    expect(source("app/blog/[slug]/page.tsx")).toContain("meta.authorName || EDITORIAL_AUTHOR");
  });
});

describe("About page", () => {
  it("says what ESIMPROVE is, with the live number of destinations, in every language", () => {
    for (const locale of ["en", "es", "fr", "ar"] as const) {
      const lead = getDictionary(locale)["about.lead"]!;
      expect(lead, locale).toMatch(/^ESIMPROVE /);
      expect(lead, locale).toContain("{destinations}");
    }
  });
});

describe("phone header", () => {
  it("shows sign-in as an icon on narrow phones and keeps its text for screen readers", () => {
    const css = source("app/globals.css").replace(/\r\n/g, "\n");
    expect(css).toMatch(/@media \(max-width: 389px\) \{\s*\.es-header-actions > a\.es-signin > span \{[^}]*clip-path/);
    expect(css).toMatch(/@media \(max-width: 460px\) \{\s*html:not\(\[lang="en"\]\) \.es-header-actions > a\.es-signin > span,/);
    expect(source("components/site-header.tsx")).toContain('<span>{t("nav.signIn")}</span>');
  });
});

describe("product markup on destination pages", () => {
  it("gives every listed plan its own picture, description and brand", () => {
    const page = source("app/destinations/[slug]/page.tsx");
    const product = page.slice(page.indexOf('"@type": "Product"'), page.indexOf('"@type": "FAQPage"'));
    expect(product).toContain("image: `${siteUrl}/og/plan/${plan.slug}`");
    expect(product).toContain('description: t("plan.metaDescription"');
    expect(product).toContain('brand: { "@type": "Brand", name: "ESIMPROVE" }');
  });
});
