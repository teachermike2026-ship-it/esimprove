/**
 * Google Play list: every destination, up to 4 plans each (about 5, 10, 15
 * and 20 GB, validity closest to 15 days, no daily or unlimited plans),
 * priced by the same cost rule. The app home and search use this list.
 */
import { describe, expect, it } from "vitest";
import catalogue from "@/lib/play-billing/play-catalogue.json";
import { playCountries, playCountryCodes, productAreaCode } from "@/lib/play-billing/app-destinations";
import { PLAY_PRODUCT_ID_PATTERN } from "@/lib/play-billing/products";
import {
  PLAY_CATALOGUE_LIMIT,
  PLAY_COUNTRY_RANKING,
  PLAY_REGIONAL_CODES,
  PLAY_TARGET_GB,
  isCountryPlanId,
  isStandardPlanSlug,
  planShape,
  selectPlayCataloguePerDestination,
  type SelectablePlan,
} from "@/lib/play-billing/selection";

const plan = (slug: string, gb: number, days: number, costMinor = 100, status = "published"): SelectablePlan => ({
  slug,
  status,
  costMinor,
  dataMb: Math.round(gb * 1000),
  validityDays: days,
});
const pick = (plans: SelectablePlan[], code = "fr") =>
  selectPlayCataloguePerDestination(plans, { ranking: [code], regional: [] });

describe("planShape", () => {
  it("reads data and validity from the database columns", () => {
    expect(planShape(plan("esim-fr-5-30", 5, 30))).toEqual({ gb: 5, days: 30 });
  });

  it("falls back to the plan name for exports without them", () => {
    expect(planShape({ slug: "esim-fr-5-30", status: "published", name: "France 5 GB · 30 days" })).toEqual({ gb: 5, days: 30 });
    expect(planShape({ slug: "esim-fr-0-5-7", status: "published", name: "France 500 MB · 7 days" })).toEqual({ gb: 0.5, days: 7 });
  });

  it("leaves out daily, unlimited, one-day and unreadable plans", () => {
    expect(planShape(plan("esim-fr-1-daily", 1, 1))).toBeNull();
    expect(planShape(plan("esim-fr-1-daily-1mbps", 1, 1))).toBeNull();
    expect(planShape({ slug: "esim-jp-unl-10-kddi", status: "published", name: "Japan Unlimited · 10 days" })).toBeNull();
    expect(planShape(plan("esim-fr-1-1", 1, 1))).toBeNull();
    expect(planShape({ slug: "esim-fr-x", status: "published", name: "France" })).toBeNull();
  });

  it("tells standard plans from network variants", () => {
    expect(isStandardPlanSlug("esim-fr-5-30")).toBe(true);
    expect(isStandardPlanSlug("esim-fr-0-5-7")).toBe(true);
    expect(isStandardPlanSlug("esim-hk-5-30-nonhkip")).toBe(false);
    expect(isStandardPlanSlug("esim-us-5-30-premium")).toBe(false);
  });
});

describe("selectPlayCataloguePerDestination", () => {
  it("targets about 5, 10, 15 and 20 GB", () => {
    expect([...PLAY_TARGET_GB]).toEqual([5, 10, 15, 20]);
  });

  it("takes the exact sizes when they exist", () => {
    const result = pick([plan("esim-fr-5-30", 5, 30), plan("esim-fr-10-30", 10, 30), plan("esim-fr-15-30", 15, 30), plan("esim-fr-20-30", 20, 30), plan("esim-fr-50-30", 50, 30)]);
    expect(result.slugs).toEqual(["esim-fr-10-30", "esim-fr-15-30", "esim-fr-20-30", "esim-fr-5-30"]);
    expect(result.fewer).toEqual([]);
  });

  it("prefers 15 days, then 14, then 30, then the nearest to 15", () => {
    expect(pick([plan("esim-fr-5-30", 5, 30), plan("esim-fr-5-15", 5, 15), plan("esim-fr-5-14", 5, 14)]).slugs).toEqual(["esim-fr-5-15"]);
    expect(pick([plan("esim-fr-5-30", 5, 30), plan("esim-fr-5-14", 5, 14), plan("esim-fr-5-7", 5, 7)]).slugs).toEqual(["esim-fr-5-14"]);
    expect(pick([plan("esim-fr-5-30", 5, 30), plan("esim-fr-5-7", 5, 7), plan("esim-fr-5-90", 5, 90)]).slugs).toEqual(["esim-fr-5-30"]);
    expect(pick([plan("esim-fr-5-7", 5, 7), plan("esim-fr-5-90", 5, 90)]).slugs).toEqual(["esim-fr-5-7"]);
  });

  it("uses the nearest size when the exact one is missing, and fills the 4th slot with the next size not yet taken", () => {
    const result = pick([plan("esim-fr-3-15", 3, 15), plan("esim-fr-5-30", 5, 30), plan("esim-fr-10-30", 10, 30), plan("esim-fr-20-30", 20, 30), plan("esim-fr-50-30", 50, 30)]);
    expect(result.destinations[0].plans.map((p) => [p.targetGb, p.gb, p.days])).toEqual([
      [5, 5, 30],
      [10, 10, 30],
      [15, 20, 30],
      [20, 3, 15],
    ]);
  });

  it("takes the larger size on a tie", () => {
    const result = selectPlayCataloguePerDestination([plan("esim-fr-10-30", 10, 30), plan("esim-fr-20-30", 20, 30)], {
      ranking: ["fr"],
      regional: [],
      targets: [15],
    });
    expect(result.slugs).toEqual(["esim-fr-20-30"]);
  });

  it("prefers the standard plan to network variants, then the lower cost", () => {
    expect(pick([plan("esim-hk-5-30-nonhkip", 5, 30, 50), plan("esim-hk-5-30", 5, 30, 90)], "hk").slugs).toEqual(["esim-hk-5-30"]);
    expect(pick([plan("esim-us-5-30-premium", 5, 30, 300), plan("esim-us-5-30-usip", 5, 30, 200)], "us").slugs).toEqual(["esim-us-5-30-usip"]);
  });

  it("never takes daily, unlimited, or unpublished plans, and lists destinations with fewer than 4", () => {
    const result = selectPlayCataloguePerDestination(
      [
        plan("esim-fr-5-daily", 5, 1),
        { slug: "esim-jp-unl-10-kddi", status: "published", name: "Japan Unlimited · 10 days" },
        plan("esim-es-5-30", 5, 30, 100, "archived"),
        plan("esim-us-5-30", 5, 30),
      ],
      { ranking: ["fr", "es", "us", "jp"], regional: [] },
    );
    expect(result.slugs).toEqual(["esim-us-5-30"]);
    expect(result.fewer).toEqual([
      { code: "fr", plans: 0 },
      { code: "us", plans: 1 },
      { code: "jp", plans: 0 },
    ]);
  });

  it("orders ranked countries, then regions, then the rest alphabetically, and stops at the limit", () => {
    const plans = [plan("esim-zw-5-30", 5, 30), plan("esim-ad-5-30", 5, 30), plan("esim-eu-5-30", 5, 30), plan("esim-fr-5-30", 5, 30)];
    const all = selectPlayCataloguePerDestination(plans, { ranking: ["fr"], regional: ["eu"] });
    expect(all.destinations.map((d) => d.code)).toEqual(["fr", "eu", "ad", "zw"]);
    const limited = selectPlayCataloguePerDestination(plans, { ranking: ["fr"], regional: ["eu"], limit: 2 });
    expect(limited.slugs).toEqual(["esim-eu-5-30", "esim-fr-5-30"]);
    expect(limited.stoppedAt).toBe("ad");
  });
});

describe("the shipped Google Play list", () => {
  const ids = (catalogue as { productIds: string[]; count: number }).productIds;
  const byArea = new Map<string, string[]>();
  for (const id of ids) byArea.set(productAreaCode(id)!, [...(byArea.get(productAreaCode(id)!) ?? []), id]);

  it("holds 954 valid, unique product IDs, within the 1,000 limit", () => {
    expect(ids).toHaveLength(954);
    expect((catalogue as { count: number }).count).toBe(954);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeLessThanOrEqual(PLAY_CATALOGUE_LIMIT);
    for (const id of ids) expect(id).toMatch(PLAY_PRODUCT_ID_PATTERN);
  });

  it("has no daily or unlimited product, and at most 4 per destination", () => {
    expect(ids.filter((id) => /_daily|_unl_/.test(id))).toEqual([]);
    // One destination = a country code, or a region code plus its number of areas
    // (esim_af_29_* is Africa, esim_af_* is Afghanistan).
    const byDestination = new Map<string, number>();
    for (const id of ids) {
      const key = isCountryPlanId(id) ? productAreaCode(id)! : `${productAreaCode(id)}_${id.split("_")[2]}`;
      byDestination.set(key, (byDestination.get(key) ?? 0) + 1);
    }
    for (const n of byDestination.values()) expect(n).toBeLessThanOrEqual(4);
    expect(byDestination.size).toBe(240);
    expect(byArea.size).toBe(217);
  });

  it("sells France and Spain as 5, 10 and 20 GB for 30 days plus 3 GB for 15 days", () => {
    expect(byArea.get("fr")!.sort()).toEqual(["esim_fr_10_30", "esim_fr_20_30", "esim_fr_3_15", "esim_fr_5_30"]);
    expect(byArea.get("es")!.sort()).toEqual(["esim_es_10_30", "esim_es_20_30", "esim_es_3_15", "esim_es_5_30"]);
  });

  it("sells the USA's 15 GB plan", () => {
    expect(byArea.get("us")).toContain("esim_us_15_30");
  });

  it("now includes destinations outside the old top 50, and regions", () => {
    expect(byArea.has("ad")).toBe(true);
    expect(byArea.has("af")).toBe(true);
    expect(byArea.has("eu")).toBe(true);
  });
});

describe("app home and search use the new list", () => {
  const countries = playCountries();

  it("lists every country sold in the app, ranked countries first", () => {
    expect(countries.slice(0, 6).map((c) => c.code)).toEqual(["FR", "ES", "US", "CN", "TR", "IT"]);
    const ranked = countries.filter((c) => PLAY_COUNTRY_RANKING.includes(c.code.toLowerCase()));
    expect(countries.slice(0, ranked.length)).toEqual(ranked);
    const others = countries.slice(ranked.length).map((c) => c.code);
    expect(others).toEqual([...others].sort());
    expect(others).toContain("AD");
    expect(others).toContain("AF");
  });

  it("leaves out multi-country regions, so Asia is not read as American Samoa", () => {
    const codes = playCountryCodes();
    for (const region of PLAY_REGIONAL_CODES) expect(codes.has(region.toUpperCase())).toBe(false);
    expect(countries).toHaveLength(201);
  });

  it("gives each country its own products, at most 4", () => {
    for (const country of countries) {
      expect(country.productIds.length).toBeGreaterThan(0);
      expect(country.productIds.length).toBeLessThanOrEqual(4);
      for (const id of country.productIds) expect(productAreaCode(id)).toBe(country.code.toLowerCase());
    }
  });
});
