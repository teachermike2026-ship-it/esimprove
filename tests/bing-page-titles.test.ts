import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { es } from "@/lib/i18n/dictionaries/es";
import { fr } from "@/lib/i18n/dictionaries/fr";
import { ar } from "@/lib/i18n/dictionaries/ar";

/** Bing reported page titles such as "About" as too short. Suffix: " | Esimprove". */
const dictionaries: Record<string, Record<string, string>> = { en, es, fr, ar };
const SUFFIX = " | Esimprove".length;
const KEYS = [
  "about.metaTitle",
  "contact.metaTitle",
  "guides.metaTitle",
  "compatibility.metaTitle",
  "regions.metaTitle",
  "catalog.metaDestinationsTitle",
  "catalog.metaPlansTitle",
];
const REGIONS = ["africa", "asia", "europe", "global", "middle-east", "north-america", "oceania", "south-america"];

describe("main page titles", () => {
  for (const [locale, dict] of Object.entries(dictionaries)) {
    it(`say what the page is, and fit in search results (${locale})`, () => {
      const titles = KEYS.map((key) => dict[key]!);
      for (const region of REGIONS) titles.push(dict["regions.searchRegionTitle"]!.replace("{region}", dict[`region.${region}`]!));
      for (const title of titles) {
        expect(title.length + SUFFIX, title).toBeGreaterThanOrEqual(38);
        expect(title.length + SUFFIX, title).toBeLessThanOrEqual(60);
        expect(title).toContain("eSIM");
      }
      expect(new Set(titles).size).toBe(titles.length);
    });
  }

  it("leave the visible heading of region pages as it was", () => {
    expect(readFileSync("app/regions/[slug]/page.tsx", "utf8")).toContain('<h1>{t("regions.metaRegionTitle", { region: regionName })}</h1>');
    expect(en["regions.metaRegionTitle"]).toBe("{region} eSIM plans");
  });
});

describe("page weight", () => {
  it("draws icons and flags in the browser, so list pages do not carry each drawing twice", () => {
    for (const file of ["components/icons.tsx", "components/country-flag-image.tsx"]) {
      expect(readFileSync(file, "utf8")).toMatch(/^"use client";/);
    }
  });
});
