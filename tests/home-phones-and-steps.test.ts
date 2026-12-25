import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { DestinationSummary, PlanSummary, RegionSummary } from "@/lib/catalog";
import { homePhones } from "@/lib/home-phones";
import { getDictionary } from "@/lib/i18n/dictionaries";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

const place = (slug: string, countryCode: string, coverage: string[] = []) =>
  ({ id: slug, slug, name: slug, countryCode, coverage, regionSlug: "europe", planCount: 2, fromPriceMinor: 200 }) as unknown as DestinationSummary;
const plan = (slug: string, dataMb: number, validityDays: number, priceMinor: number) =>
  ({ id: slug, slug, name: slug, dataMb, validityDays, priceMinor, currency: "USD" }) as unknown as PlanSummary;

const france = place("france", "FR");
const japan = place("japan", "JP");
const europe = place("europe-pack", "EU-42", ["FR", "DE"]);
const world = place("world-pack", "GL-139", ["FR", "JP"]);
const regions = [{ slug: "europe", planCount: 8, destinationCount: 4, fromPriceMinor: 200 }] as unknown as RegionSummary[];
const base = { destinations: [france, japan, europe, world], regions, locale: "en" as const, t: (key: string) => key };

describe("phones on the home page", () => {
  it("shows the page's own countries with catalogue plans and prices", () => {
    const phones = homePhones({
      ...base,
      picks: [
        { destination: japan, plans: [plan("jp-5", 5000, 30, 900), plan("jp-1", 1000, 7, 300)] },
        { destination: france, plans: [plan("fr-1", 1000, 7, 250)] },
      ],
    });
    expect(phones?.destinations.map((item) => [item.slug, item.name, item.priceMinor])).toEqual([
      ["japan", "Japan", 300],
      ["france", "France", 250],
    ]);
    expect(phones?.detail?.plans.map((item) => item.slug)).toEqual(["jp-1", "jp-5"]);
    expect(phones?.search?.results.map((item) => item.slug)).toEqual(["france", "europe-pack", "world-pack"]);
    expect(phones?.packages?.map((item) => item.slug)).toEqual(["europe-pack", "world-pack"]);
    expect([phones?.destinationCount, phones?.regionCount, phones?.planCount]).toEqual([4, 1, 8]);
  });

  it("shows no phones when there is nothing to sell", () => {
    expect(homePhones({ ...base, picks: [{ destination: france, plans: [] }] })).toBeNull();
  });

  it("sit under the payment logos, and stay out of the Android app", () => {
    const home = read("app/page.tsx");
    expect(home.indexOf("<PhoneShowcase")).toBeGreaterThan(home.indexOf("<PaymentBar />"));
    expect(home).toContain('className="es-shell es-travel-phones" data-app-price=""');
  });
});

describe("three ticked steps", () => {
  it("has exactly three steps in every language", () => {
    for (const locale of ["en", "fr", "es", "ar"] as const) {
      const words = getDictionary(locale) as Record<string, string>;
      expect(words["home.travel.lead"].split(". "), locale).toHaveLength(3);
    }
  });
});

describe("first checkout step", () => {
  it("gives sign up and guest the same blue button", () => {
    const entry = read("components/checkout-entry.tsx");
    expect(entry).not.toContain("button-secondary");
    expect(entry.match(/className="button button-wide"/g)).toHaveLength(2);
  });
});
