/**
 * Google Play list grouped by destination NAME, not by the short area code:
 * "af" is Afghanistan, Africa and Africa (21 areas), so grouping by code merged
 * them and left destinations out. Each named destination now gets its own plans.
 */
import { describe, expect, it } from "vitest";
import catalogue from "@/lib/play-billing/play-catalogue.json";
import { playCountries, productAreaCode } from "@/lib/play-billing/app-destinations";
import {
  isCountryPlanId,
  planDestinationName,
  selectPlayCatalogueByDestinationName,
  type SelectablePlan,
} from "@/lib/play-billing/selection";

const plan = (slug: string, name: string, costMinor = 100): SelectablePlan => ({ slug, name, status: "published", costMinor });
const four = (prefix: string, label: string): SelectablePlan[] => [
  plan(`${prefix}-3-15`, `${label} 3 GB · 15 days`),
  plan(`${prefix}-5-30`, `${label} 5 GB · 30 days`),
  plan(`${prefix}-10-30`, `${label} 10 GB · 30 days`),
  plan(`${prefix}-20-30`, `${label} 20 GB · 30 days`),
];

describe("planDestinationName", () => {
  it("takes the part of the name before the data amount", () => {
    expect(planDestinationName({ name: "France 5 GB · 30 days" })).toBe("France");
    expect(planDestinationName({ name: "Europe (35 areas) 10 GB · 30 days" })).toBe("Europe (35 areas)");
    expect(planDestinationName({ name: "Ireland & UK 1 GB · 3 days" })).toBe("Ireland & UK");
    expect(planDestinationName({ name: "UAE 500 MB · 7 days" })).toBe("UAE");
    expect(planDestinationName({ name: "Spain 0.5 GB · 7 days" })).toBe("Spain");
  });

  it("is null without a data amount (unlimited plans) or a name", () => {
    expect(planDestinationName({ name: "Japan Unlimited · 10 days" })).toBeNull();
    expect(planDestinationName({ name: "" })).toBeNull();
    expect(planDestinationName({})).toBeNull();
  });
});

describe("isCountryPlanId", () => {
  it("reads single-country slugs and product IDs", () => {
    expect(isCountryPlanId("esim-fr-10-30")).toBe(true);
    expect(isCountryPlanId("esim_fr_10_30")).toBe(true);
    expect(isCountryPlanId("esim_jp_12_4_kddi")).toBe(true);
    expect(isCountryPlanId("esim-ae-0-5-7")).toBe(true);
  });

  it("reads regional slugs, which start with the number of areas", () => {
    expect(isCountryPlanId("esim-af-21-10-30")).toBe(false);
    expect(isCountryPlanId("esim_eu_35_10_30")).toBe(false);
    expect(isCountryPlanId("esim_bi_2_1_3")).toBe(false);
  });
});

describe("selectPlayCatalogueByDestinationName", () => {
  const plans = [
    ...four("esim-af", "Afghanistan"),
    ...four("esim-af-21", "Africa (21 areas)"),
    ...four("esim-fr", "France"),
    plan("esim-sg-1-daily", "Singapore 1 GB · daily"),
    plan("esim-ml-5-30", "Mali 5 GB · 30 days"),
  ];

  it("gives destinations that share a code their own plans", () => {
    const result = selectPlayCatalogueByDestinationName(plans, { ranking: ["fr"], regional: [] });
    const byName = new Map(result.destinations.map((d) => [d.name, d]));
    expect(byName.get("Afghanistan")!.plans.map((p) => p.slug).sort()).toEqual(four("esim-af", "x").map((p) => p.slug).sort());
    expect(byName.get("Africa (21 areas)")!.plans.map((p) => p.slug).sort()).toEqual(four("esim-af-21", "x").map((p) => p.slug).sort());
    expect(byName.get("Africa (21 areas)")!.region).toBe(true);
    expect(byName.get("Afghanistan")!.region).toBe(false);
  });

  it("orders ranked countries, then regions, then other countries", () => {
    const result = selectPlayCatalogueByDestinationName(plans, { ranking: ["fr"], regional: [] });
    expect(result.destinations.map((d) => d.name)).toEqual(["France", "Africa (21 areas)", "Afghanistan", "Mali", "Singapore"]);
  });

  it("reports destinations with fewer than 4 plans, including daily-only ones", () => {
    const result = selectPlayCatalogueByDestinationName(plans, { ranking: ["fr"], regional: [] });
    expect(result.fewer).toEqual([
      { name: "Mali", plans: 1 },
      { name: "Singapore", plans: 0 },
    ]);
  });

  it("stops before the destination that would pass the limit", () => {
    const result = selectPlayCatalogueByDestinationName(plans, { ranking: ["fr"], regional: [], limit: 6 });
    expect(result.slugs).toHaveLength(4);
    expect(result.stoppedAt).toBe("Africa (21 areas)");
  });
});

describe("the shipped list and the app's country list", () => {
  const ids = (catalogue as { productIds: string[] }).productIds;

  it("sells Afghanistan, Africa and Ireland & UK separately", () => {
    expect(ids.filter((id) => /^esim_af_\d+_\d+(_v2)?$/.test(id))).toHaveLength(4);
    expect(ids.some((id) => id.startsWith("esim_af_29_"))).toBe(true);
    expect(ids.some((id) => id.startsWith("esim_bi_2_"))).toBe(true);
  });

  it("keeps regional products out of the country list", () => {
    for (const country of playCountries()) {
      for (const id of country.productIds) expect(isCountryPlanId(id)).toBe(true);
    }
    const ireland = playCountries().find((c) => c.code === "BI");
    expect(ireland).toBeUndefined();
    expect(productAreaCode("esim_bi_2_1_3")).toBe("bi");
  });
});
