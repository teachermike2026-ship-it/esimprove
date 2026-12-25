import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { homeCountries, samplePlan } from "@/lib/home-countries";
import { getDictionary } from "@/lib/i18n/dictionaries";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const country = (countryCode: string, planCount = 3) => ({ countryCode, planCount });
const plan = (dataMb: number, validityDays: number, priceMinor: number) => ({ dataMb, validityDays, priceMinor });

describe("home page countries", () => {
  it("keeps the chosen order", () => {
    const list = ["JP", "ES", "AE", "US", "FR", "TR"].map((code) => country(code));
    expect(homeCountries(list).map((item) => item.countryCode)).toEqual(["TR", "FR", "US", "AE", "JP"]);
  });

  it("replaces a country without plans", () => {
    const list = [country("TR", 0), ...["FR", "US", "AE", "JP", "ES"].map((code) => country(code))];
    expect(homeCountries(list).map((item) => item.countryCode)).toEqual(["FR", "US", "AE", "JP", "ES"]);
  });

  it("shows a real 1 GB, 7 day plan, else the nearest honest choice", () => {
    expect(samplePlan([plan(500, 1, 99), plan(1024, 7, 309), plan(1000, 30, 250)])?.priceMinor).toBe(309);
    expect(samplePlan([plan(500, 1, 99), plan(1000, 30, 250)])?.priceMinor).toBe(250);
    expect(samplePlan([plan(3072, 30, 900), plan(500, 1, 99)])?.priceMinor).toBe(99);
    expect(samplePlan([])).toBeNull();
  });
});

describe("home page layout", () => {
  it("goes search, countries, payment bar", () => {
    const home = read("app/page.tsx");
    const at = ["<TravelArt />", '<DestinationSearch id="hero-search"', "<HomeCountryCards", "<PaymentBar />"].map((part) => home.indexOf(part));
    expect(Math.min(...at)).toBeGreaterThan(0);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("has its texts in every language", () => {
    for (const locale of ["en", "fr", "es", "ar"] as const) {
      const words = getDictionary(locale) as Record<string, string>;
      for (const key of ["title", "titleEnd", "lead", "planLine", "seeAll", "payLabel"]) {
        expect(words[`home.travel.${key}`], `${locale} ${key}`).toBeTruthy();
      }
      expect(words["home.travel.planLine"]).toContain("{data}");
      expect(words["home.travel.seeAll"]).toContain("{count}");
    }
  });
});
