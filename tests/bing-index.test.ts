/** Bing only: thin country pages are left out of its index; other search engines are untouched. */
import { describe, expect, it, vi } from "vitest";

const catalog = vi.hoisted(() => ({ planCount: 15 }));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/db/client", () => ({ getDb: async () => ({}) }));
vi.mock("@/lib/i18n/server", () => ({
  getLocale: async () => "en",
  getI18n: async () => ({ locale: "en", t: (key: string) => key, href: (path: string) => path }),
}));
vi.mock("@/lib/catalog", async (original) => ({
  ...(await original<typeof import("@/lib/catalog")>()),
  getDestinationBySlug: async (_db: unknown, slug: string) => ({
    destination: { id: slug, slug, name: slug, countryCode: "", summary: "" },
    region: { slug: "test" },
  }),
  getPlansForDestination: async () => [],
}));
vi.mock("@/lib/destination-facts", () => ({
  destinationFacts: () => ({
    planCount: catalog.planCount, fromPriceMinor: 209, currency: "USD",
    minDataMb: 1024, maxDataMb: 10240, minValidityDays: 7, maxValidityDays: 30,
  }),
}));

import { BING_MIN_PLANS, bingDestinationMeta, bingShouldIndexDestination } from "@/lib/bing-index";
import { generateMetadata } from "@/app/destinations/[slug]/page";

const metadataOf = (slug: string, planCount: number) => {
  catalog.planCount = planCount;
  return generateMetadata({ params: Promise.resolve({ slug }) });
};

describe("Bing index rule for country pages", () => {
  it("keeps countries with a written guide, whatever the number of plans", () => {
    for (const slug of ["turkey", "japan", "united-states", "morocco"]) {
      expect(bingShouldIndexDestination(slug, 1), slug).toBe(true);
      expect(bingDestinationMeta(slug, 1)).toEqual({});
    }
  });

  it("keeps countries with a large choice of plans", () => {
    expect(bingShouldIndexDestination("no-such-country", BING_MIN_PLANS)).toBe(true);
    expect(bingShouldIndexDestination("no-such-country", BING_MIN_PLANS - 1)).toBe(false);
  });

  it("the page asks only Bing to skip a small country, and keeps everything else", async () => {
    const thin = await metadataOf("chad", 15);
    expect(thin.other).toEqual({ bingbot: "noindex, follow" });
    // No general or Google rule: they keep the site-wide "index, follow".
    expect(thin.robots).toBeUndefined();
    expect(thin.alternates?.canonical).toMatch(/\/destinations\/chad$/);
    expect(thin.openGraph).toBeTruthy();
  });

  it("the page adds nothing for a country Bing should show", async () => {
    expect((await metadataOf("italy", BING_MIN_PLANS)).other).toBeUndefined();
    expect((await metadataOf("turkey", 3)).other).toBeUndefined();
  });
});
