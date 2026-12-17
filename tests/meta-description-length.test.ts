import { describe, expect, it } from "vitest";
import { guides } from "@/lib/guides";
import { en } from "@/lib/i18n/dictionaries/en";
import { es } from "@/lib/i18n/dictionaries/es";
import { fr } from "@/lib/i18n/dictionaries/fr";
import { ar } from "@/lib/i18n/dictionaries/ar";

/**
 * Bing Webmaster Tools flags short meta descriptions ("aim for 150-160
 * characters"). Texts stay in a range search engines show without cutting.
 */
const MIN = 120;
const MAX = 165;
const dictionaries: Record<string, Record<string, string>> = { en, es, fr, ar };
const KEYS = [
  "home.metaDescription",
  "catalog.metaDestinationsDescription",
  "catalog.metaPlansDescription",
  "contact.metaDescription",
  "guides.metaDescription",
  "regions.metaDescription",
  "compatibility.metaDescription",
];
const REGIONS = ["africa", "asia", "europe", "global", "middle-east", "north-america", "oceania", "south-america"];

function expectLength(text: string, label: string): void {
  expect(text.length, `${label}: "${text}"`).toBeGreaterThanOrEqual(MIN);
  expect(text.length, `${label}: "${text}"`).toBeLessThanOrEqual(MAX);
}

describe("meta descriptions are long enough for search results", () => {
  for (const [locale, dict] of Object.entries(dictionaries)) {
    it(`main pages (${locale})`, () => {
      for (const key of KEYS) expectLength(dict[key] ?? "", `${locale} ${key}`);
    });

    it(`region pages (${locale})`, () => {
      for (const region of REGIONS) {
        const name = dict[`region.${region}`];
        expect(name, `${locale} region.${region}`).toBeTruthy();
        expectLength(dict["regions.searchRegionDescription"]!.replace("{region}", name!), `${locale} ${region}`);
      }
    });
  }

  it("guide pages", () => {
    for (const guide of guides) expectLength(guide.metaDescription ?? guide.summary, guide.slug);
  });

  it("no two main pages share a description", () => {
    for (const dict of Object.values(dictionaries)) {
      expect(new Set(KEYS.map((key) => dict[key])).size).toBe(KEYS.length);
    }
  });
});
