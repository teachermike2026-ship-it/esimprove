/**
 * Search and AI visibility fixes:
 * - Organization structured data always present (name, url, logo, description, email);
 *   social links only when Admin > SEO has them.
 * - Sitemap: one entry per language, and lastmod only where it is real.
 * - Destination pages: "eSIM for {country}" wording, a price-by-data-size table
 *   built from the catalogue, an install section, and "1 day" (not "1 days").
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import sharp from "sharp";

import type { DatabaseHandle } from "@/lib/db/client";
import type { PlanSummary } from "@/lib/catalog";
import { destinationFacts } from "@/lib/destination-facts";
import { buildSiteJsonLd, DEFAULT_LOGO_PATH, ORGANIZATION_DESCRIPTION, withOrganizationDefaults, type SeoSettings } from "@/lib/seo";
import { buildSitemap, withLanguageEntries } from "@/lib/sitemap";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { makeTestDb } from "./helpers/db";

const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

const EMPTY_ORG: SeoSettings = {
  siteName: "Esimprove",
  homepageTitle: "",
  homepageDescription: "",
  titleTemplate: "{title} | {site_name}",
  canonicalBase: "https://esimprove.com",
  defaultOgImage: "",
  defaultOgTitle: "",
  defaultOgDescription: "",
  logoUrl: "",
  faviconUrl: "",
  organizationName: "",
  organizationUrl: "",
  organizationSameAs: [],
  robotsDefault: "index, follow",
  indexDefault: true,
  gscVerificationToken: null,
  gscProperty: "",
  ga4MeasurementId: "",
  updatedAt: new Date("2026-12-01"),
};

const graphOf = (settings: SeoSettings) => JSON.parse(buildSiteJsonLd(settings))["@graph"] as Array<Record<string, unknown>>;

describe("Organization structured data", () => {
  it("is filled in when Admin > SEO leaves the organization empty", () => {
    const graph = graphOf(withOrganizationDefaults(EMPTY_ORG));
    const org = graph.find((node) => node["@type"] === "Organization")!;
    expect(org).toMatchObject({
      "@id": "https://esimprove.com/#organization",
      name: "Esimprove",
      url: "https://esimprove.com",
      description: "Travel eSIM store",
      email: "contact@esimprove.com",
      logo: { "@type": "ImageObject", url: "https://esimprove.com/icons/icon-512.png" },
    });
    expect(ORGANIZATION_DESCRIPTION).toBe("Travel eSIM store");
    expect(org.sameAs).toBeUndefined();
    const site = graph.find((node) => node["@type"] === "WebSite")!;
    expect((site.publisher as Record<string, unknown>)["@id"]).toBe(org["@id"]);
    expect(graph.filter((node) => node["@type"] === "Organization")).toHaveLength(1);
  });

  it("keeps values set in Admin > SEO, social links included", () => {
    const graph = graphOf(
      withOrganizationDefaults({
        ...EMPTY_ORG,
        organizationName: "Esimprove Travel",
        logoUrl: "https://cdn.example.test/logo.png",
        organizationSameAs: ["https://social.example.test/esimprove"],
      }),
    );
    const org = graph.find((node) => node["@type"] === "Organization")!;
    expect(org.name).toBe("Esimprove Travel");
    expect(org.logo).toEqual({ "@type": "ImageObject", url: "https://cdn.example.test/logo.png" });
    expect(org.sameAs).toEqual(["https://social.example.test/esimprove"]);
  });

  it("uses a real 512 x 512 PNG logo, and the root layout applies the defaults", async () => {
    const meta = await sharp(path.join(process.cwd(), "public", DEFAULT_LOGO_PATH)).metadata();
    expect(meta.format).toBe("png");
    expect([meta.width, meta.height]).toEqual([512, 512]);
    expect(source("app/layout.tsx")).toContain("buildSiteJsonLd(withOrganizationDefaults(settings))");
  });
});

describe("sitemap language entries", () => {
  it("lists every language version as its own entry with the same alternates", () => {
    const languages = {
      en: "https://esimprove.com/destinations/morocco",
      fr: "https://esimprove.com/fr/destinations/morocco",
      es: "https://esimprove.com/es/destinations/morocco",
      ar: "https://esimprove.com/ar/destinations/morocco",
      "x-default": "https://esimprove.com/destinations/morocco",
    };
    const out = withLanguageEntries([
      { url: languages.en, alternates: { languages }, priority: 0.8 },
      { url: "https://esimprove.com/blog/some-article", priority: 0.7 },
    ]);
    expect(out.map((entry) => entry.url)).toEqual([languages.en, languages.fr, languages.es, languages.ar, "https://esimprove.com/blog/some-article"]);
    for (const entry of out.slice(0, 4)) {
      expect(entry.alternates?.languages).toEqual(languages);
      expect(entry.priority).toBe(0.8);
    }
    expect(out[4]!.alternates).toBeUndefined();
  });
});

describe("sitemap built from the database", () => {
  let handle: DatabaseHandle;
  beforeAll(async () => {
    handle = await makeTestDb();
  }, 180_000);
  afterAll(async () => {
    await handle.close();
  });

  it("has French, Spanish and Arabic URLs, unique, and no made-up dates", async () => {
    const entries = await buildSitemap(handle.db);
    const urls = entries.map((entry) => entry.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const prefix of ["/fr/", "/es/", "/ar/"]) {
      expect(urls.some((url) => url.includes(`${prefix}destinations/`))).toBe(true);
      expect(urls.some((url) => url.includes(`${prefix}legal/terms`))).toBe(true);
    }
    expect(urls.filter((url) => url.includes("/blog/")).every((url) => !/\/(fr|es|ar)\/blog/.test(url))).toBe(true);
    for (const entry of entries) {
      if (!entry.lastModified) continue;
      const day = new Date(entry.lastModified).toISOString().slice(0, 10);
      expect(["2026-01-01", "2026-10-01"]).not.toContain(day);
    }
    const terms = entries.find((entry) => entry.url.endsWith("/legal/terms"))!;
    expect(terms.lastModified).toBeUndefined();
    const guide = entries.find((entry) => entry.url.endsWith("/guides/install-ios"))!;
    expect(guide.lastModified).toBeUndefined();
  });
});

function plan(slug: string, dataMb: number, validityDays: number, priceMinor: number, features: string[] = []): PlanSummary {
  return {
    id: slug,
    slug,
    name: slug,
    destinationId: "d",
    destinationName: "Morocco",
    destinationSlug: "morocco",
    countryCode: "MA",
    regionName: "Africa",
    regionSlug: "africa",
    accent: "",
    supplierKey: "esimaccess",
    supplierProductId: slug,
    dataMb,
    validityDays,
    costMinor: 0,
    markupBps: 0,
    priceMinor,
    currency: "USD",
    taxBps: 0,
    coverageSummary: "",
    networkSummary: "IAM (4G), Orange (5G)",
    description: "",
    features,
    status: "published",
    isDemo: false,
  };
}

describe("destination price by data size", () => {
  it("keeps the cheapest plan per size, smallest first, without daily or sub-1 GB plans", () => {
    const facts = destinationFacts([
      plan("esim-ma-0-5-7", 512, 7, 309),
      plan("esim-ma-1-7", 1024, 7, 409),
      plan("esim-ma-3-15", 3072, 15, 809),
      plan("esim-ma-3-30", 3072, 30, 809),
      plan("esim-ma-5-30", 5120, 30, 1209),
      plan("esim-ma-5-30-b", 5120, 30, 1509),
      plan("esim-ma-2-daily", 2048, 1, 209, ["2 GB per day"]),
    ])!;
    expect(facts.priceBySize.map((pick) => [pick.slug, pick.priceMinor])).toEqual([
      ["esim-ma-1-7", 409],
      ["esim-ma-3-30", 809], // same price as 3 GB / 15 days: the longer validity wins
      ["esim-ma-5-30", 1209],
    ]);
  });

  it("shows at most 8 sizes", () => {
    const many = Array.from({ length: 12 }, (_, i) => plan(`esim-ma-${i + 1}-30`, (i + 1) * 1024, 30, 500 + i * 100));
    expect(destinationFacts(many)!.priceBySize).toHaveLength(8);
  });
});

describe("destination page content", () => {
  const page = source("app/destinations/[slug]/page.tsx");

  it("has the price table (hidden in the app like other website prices) and the install section", () => {
    expect(page).toContain('data-dest-sizes=""');
    expect(page).toMatch(/data-app-price="" data-dest-sizes=""/);
    expect(page).toContain("facts.priceBySize.map");
    expect(page).toContain('data-dest-install=""');
    expect(page).toContain('href("/guides/install-ios")');
    expect(page).toContain('href("/guides/install-android")');
  });

  it("has the new words in every language, and English says \"eSIM for {country}\"", async () => {
    const keys = [
      "dest.sizesTitle",
      "dest.sizesData",
      "dest.sizesValidity",
      "dest.sizesPrice",
      "dest.sizesNote",
      "dest.installTitle",
      "dest.installLead",
      "dest.installIphoneTitle",
      "dest.installIphone1",
      "dest.installIphone2",
      "dest.installIphone3",
      "dest.installAndroidTitle",
      "dest.installAndroid1",
      "dest.installAndroid2",
      "dest.installAndroid3",
      "dest.installArrive",
      "dest.installGuides",
      "dest.installGuideIos",
      "dest.installGuideAndroid",
      "catalog.cardDay",
    ];
    for (const locale of ["en", "fr", "es", "ar"] as const) {
      const dictionary = (await getDictionary(locale)) as Record<string, string>;
      for (const key of keys) expect(dictionary[key], `${locale} ${key}`).toBeTruthy();
      expect(dictionary["dest.installTitle"]).toContain("{country}");
    }
    const en = (await getDictionary("en")) as Record<string, string>;
    expect(en["catalog.destinationTitle"]).toBe("eSIM for {country}");
    expect(en["dest.seoTitle"]).toBe("eSIM for {country} — prepaid data from {price}");
    expect(en["catalog.cardDay"]).toBe("day");
    expect(en["dest.oneDay"]).toBe("1 day");
  });

  it("says \"1 day\" on plan cards, not \"1 days\"", () => {
    const card = source("components/plan-card.tsx");
    expect(card).toContain('plan.validityDays === 1 ? t("dest.oneDay")');
    expect(card).toContain('plan.validityDays === 1 ? t("catalog.cardDay") : t("catalog.cardDays")');
  });
});
