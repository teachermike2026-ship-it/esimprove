/**
 * Finding and choosing a plan: what a search text means, labels that tell
 * look-alike plans apart, the short list of picks, and honest delivery wording.
 */
import { describe, expect, it } from "vitest";
import { buildAppShop } from "@/lib/app-shop";
import { searchShop } from "@/lib/app-shop-view";
import type { AppShopPlanRow, DestinationSummary, PlanSummary } from "@/lib/catalog";
import { destinationSearchNames, suggestDestinations } from "@/lib/destination-search";
import { getDictionary, type TranslationKey } from "@/lib/i18n/dictionaries";
import { pickPlans } from "@/lib/plan-picks";
import { resolvePlanSearch } from "@/lib/plan-search";
import { planDataLabel, planTags } from "@/lib/plan-traits";
import { touristRank } from "@/lib/play-billing/app-destinations";

const COUNTRIES: Array<[string, string]> = [
  ["GB", "United Kingdom"], ["UA", "Ukraine"], ["US", "United States"], ["AE", "United Arab Emirates"],
  ["TR", "Turkey"], ["ID", "Indonesia"], ["JP", "Japan"], ["FR", "France"], ["KR", "South Korea"],
  ["ZA", "South Africa"], ["PA", "Panama"], ["USCA", "USA & Canada"], ["EU", "Europe (35 areas)"], ["AF-23", "Africa (23 areas)"],
];
const multi = new Set(["USCA", "EU", "AF-23"]);
const LIST = COUNTRIES.map(([code, name]) => ({
  id: code,
  slug: name.toLowerCase().replace(/\W+/g, "-"),
  name,
  countryCode: code,
  planCount: 5,
})) as unknown as DestinationSummary[];
// "EU" is not an ISO country here; everything else uses real codes.
const search = (typed: string, regions?: Map<string, string>) => resolvePlanSearch(typed, LIST, regions);

describe("what a search means", () => {
  it.each([
    ["uk", "GB"], ["UK", "GB"], ["usa", "US"], ["dubai", "AE"], ["london", "GB"], ["bali", "ID"],
    ["turky", "TR"], ["japn", "JP"], ["تركيا", "TR"], ["فرنسا", "FR"], ["دبي", "AE"], ["korea", "KR"],
    ["esim turkey", "TR"], ["Türkiye", "TR"], ["united kingdom", "GB"], ["paris", "FR"], ["estambul", "TR"], ["Tokio", "JP"], ["Séoul", "KR"],
  ])("%s", (typed, code) => {
    expect(search(typed).best?.id).toBe(code);
  });

  it("lists other matches after the best one", () => {
    expect(search("uk").destinations.map((d) => d.id)).toEqual(["GB", "UA"]);
    expect(search("usa").destinations.map((d) => d.id)).toContain("USCA");
  });

  it("does not guess when several places fit, or when none does", () => {
    expect(search("united").best).toBeNull();
    expect(search("united").destinations.map((d) => d.id)).toEqual(expect.arrayContaining(["US", "GB", "AE"]));
    for (const typed of ["", "a", "zzzzzz", "5 GB", "x".repeat(5000)]) expect(search(typed).destinations).toEqual([]);
  });

  it("reads a data size next to the place, and region names in the page's language", () => {
    expect(search("turkey 5 GB")).toMatchObject({ best: { id: "TR" }, dataMb: { min: 5000, max: 5120 } });
    expect(search("أفريقيا", new Map([["africa", "أفريقيا"]])).destinations[0]?.id).toBe("AF-23");
  });

  it("suggests cities and small spelling mistakes in the search box, after country names", () => {
    const list = COUNTRIES.filter(([code]) => !multi.has(code)).map(([code, name]) => ({
      slug: code, code, label: name, names: destinationSearchNames(code, name), app: true, rank: touristRank(code),
    }));
    const codes = (typed: string) => suggestDestinations(list, typed).map((d) => d.code);
    expect(codes("london")).toEqual(["GB"]);
    expect(codes("turky")).toEqual(["TR"]);
    expect(codes("pa")[0]).toBe("PA");
  });
});

const plan = (over: Partial<PlanSummary>): PlanSummary =>
  ({ id: over.name, slug: over.name, destinationName: "Turkey", features: ["1 GB total data"], dataMb: 1024, validityDays: 7, priceMinor: 209, ...over }) as PlanSummary;

describe.each(["en", "fr", "es", "ar"] as const)("plan labels (%s)", (locale) => {
  const dict = getDictionary(locale);
  const t = (key: TranslationKey, vars: Record<string, string | number> = {}) =>
    dict[key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name]));
  const text = (item: PlanSummary) => [planDataLabel(t, item, "1 GB"), ...planTags(t, item)].join("|");

  it("tells look-alike plans apart", () => {
    const plans = [
      plan({ name: "Turkey 1GB 7Days" }),
      plan({ name: "Turkey 1GB 7Days Premium" }),
      plan({ name: "Turkey 1GB/Day", features: ["1 GB per day, then reduced speed (512 Kbps)"] }),
      plan({ name: "Turkey 1GB/Day b", features: ["1 GB per day, then reduced speed (1 Mbps)"] }),
      plan({ name: "Turkey 1GB/Day Premium", features: ["1 GB per day, then reduced speed (1Mbps)"] }),
      plan({ name: "Turkey 1GB 7Days (USIP)" }),
      plan({ name: "Turkey 1GB 7Days (nonhkip)" }),
      plan({ name: "Turkey 1GB 7Days (KDDI)" }),
      plan({ name: "Turkey Unlimited-10Mbps 3Days (KDDI)" }),
      plan({ name: "Turkey No-Throttling-Unlimited 3Days (KDDI)" }),
    ];
    expect(new Set(plans.map(text)).size).toBe(plans.length);
    expect(text(plans[0]!)).toBe("1 GB");
  });

  it("does not read a region's own brackets as an edition", () => {
    expect(planTags(t, plan({ name: "Europe (35 areas) 1GB 7Days", destinationName: "Europe (35 areas)" }))).toEqual([]);
  });

  it("does not promise the eSIM by email", () => {
    expect(dict["plan.faqActivationA"]).not.toMatch(/e-?mail|correo|البريد|بريدك/i);
  });
});

describe("the short list of plans", () => {
  const sizes: Array<[number, number, number]> = [[0.1, 7, 209], [1, 7, 209], [3, 30, 409], [5, 30, 509], [10, 30, 709], [20, 30, 1209], [50, 180, 3709]];
  const plans = sizes.map(([gb, days, price]) => plan({ name: `Turkey ${gb}GB ${days}Days`, dataMb: gb * 1024, validityDays: days, priceMinor: price }));

  it("picks a short trip, a longer trip and lots of data", () => {
    expect(pickPlans(plans).map(({ kind, plan: p }) => `${kind}:${p.name}`)).toEqual([
      "short:Turkey 1GB 7Days",
      "longer:Turkey 5GB 30Days",
      "lots:Turkey 20GB 30Days",
    ]);
  });

  it("prefers the plain plan at the same price and ignores daily plans", () => {
    const extra = [
      plan({ name: "Turkey 1GB 7Days Premium", dataMb: 1024 }),
      plan({ name: "Turkey 5GB/Day", dataMb: 5120, validityDays: 30, priceMinor: 100, features: ["5 GB per day, then reduced speed (1 Mbps)"] }),
    ];
    expect(pickPlans([...extra, ...plans]).map(({ plan: p }) => p.name)).toEqual(pickPlans(plans).map(({ plan: p }) => p.name));
  });

  it("shows a short list whole", () => {
    expect(pickPlans(plans.slice(0, 5))).toEqual([]);
  });
});

describe("the Android app's Store", () => {
  const row = (id: string, name: string, dataGb: number, validityDays: number, priceMinor: number, features: string[] = []): AppShopPlanRow => ({
    id, slug: id, name, destinationId: "TR", dataMb: dataGb * 1024, validityDays, priceMinor, currency: "USD", networkSummary: "", features,
    kind: features.some((feature) => feature.includes("per day")) ? "daily" : "data",
  });
  const rows = [
    row("a", "Turkey 1GB 7Days", 1, 7, 209),
    row("b", "Turkey 1GB 7Days Premium", 1, 7, 219),
    row("c", "Turkey 1GB/Day", 1, 1, 209, ["1 GB per day, then reduced speed (512 Kbps)"]),
    row("d", "Turkey 5GB 30Days", 5, 30, 509),
    row("e", "Turkey 20GB 30Days", 20, 30, 1209),
  ];
  const others = LIST.filter((d) => d.id !== "TR").map((d) => ({ ...row(d.id, d.name, 1, 7, 300), destinationId: d.id }));
  const shop = buildAppShop(LIST, [...rows, ...others], "en", "in_app");
  const find = (typed: string) => searchShop(shop, typed)[0]?.slug;

  it("finds countries by short names, cities and small mistakes, like the website", () => {
    expect([find("uk"), find("usa"), find("dubai"), find("london"), find("bali"), find("turky")]).toEqual([
      "united-kingdom", "united-states", "united-arab-emirates", "united-kingdom", "indonesia", "turkey",
    ]);
    expect(find("zzzz")).toBeUndefined();
  });

  it("labels the picks and tells look-alike plans apart", () => {
    const plans = shop.find((d) => d.slug === "turkey")!.plans;
    const by = (slug: string) => plans.find((p) => p.slug === slug)!;
    expect([by("a").label, by("d").label, by("e").label]).toEqual(["Short trip", "Longer trip", "Lots of data"]);
    expect(by("a").tags).toBeUndefined();
    expect(by("b").tags).toEqual(["Premium"]);
    expect(by("c").tags?.[0]).toContain("512 Kbps");
  });

  it("uses the app's language", () => {
    const [turkey] = buildAppShop(LIST, rows, "fr", "in_app");
    expect(turkey!.plans.find((p) => p.slug === "a")!.label).toBe(getDictionary("fr")["catalog.pickShort"]);
  });
});
