import { describe, expect, it } from "vitest";
import type { PlanSummary } from "@/lib/catalog";
import { DAILY_GB, estimateData, MARGIN, parseCalculatorInput, plansThatFit } from "@/lib/data-calculator";
import { howMuchData } from "@/lib/editorial/articles/how-much-data";
import { SITEMAP_STATIC_PATHS } from "@/lib/sitemap";

const plan = (values: Partial<PlanSummary>) =>
  ({ slug: "p", status: "published", dataMb: 1024, validityDays: 7, priceMinor: 100, features: [], ...values }) as PlanSummary;

describe("travel data calculator", () => {
  it("uses the daily figures and margin the published guide gives", () => {
    const text = JSON.stringify(howMuchData.body);
    for (const gb of Object.values(DAILY_GB)) expect(text).toContain(`"${gb} GB"`);
    expect(text).toContain("20–30%");
    expect(MARGIN).toBeGreaterThanOrEqual(0.2);
    expect(MARGIN).toBeLessThanOrEqual(0.3);
  });

  it("matches the guide's worked examples", () => {
    expect(estimateData({ days: 7, usage: "light", video: 0 }).totalMb).toBe(2 * 1024);
    expect(estimateData({ days: 10, usage: "medium", video: 0 }).totalMb).toBe(6.5 * 1024);
    expect(estimateData({ days: 14, usage: "heavy", video: 0 }).totalMb).toBe(26.5 * 1024);
  });

  it("does not add half a GB for a rounding error", () => {
    // (0.2 + 1) x 1.25 x 2 days is exactly 3 GB.
    expect(estimateData({ days: 2, usage: "light", video: 1 }).totalMb).toBe(3 * 1024);
  });

  it("repairs any address a visitor can type", () => {
    expect(parseCalculatorInput({})).toEqual({ destination: "", days: 7, usage: "medium", video: 0, roamingMinor: null });
    expect(parseCalculatorInput({ days: "-4", usage: "toString", video: "99", roaming: "-1" })).toMatchObject({
      days: 1, usage: "medium", video: 0, roamingMinor: null,
    });
    expect(parseCalculatorInput({ to: ["japan", "x"], days: "5000", roaming: "12,50" })).toMatchObject({
      destination: "japan", days: 90, roamingMinor: 1250,
    });
  });

  it("offers only plans that last the trip and hold enough data, cheapest first", () => {
    const estimate = estimateData({ days: 10, usage: "medium", video: 0 }); // 6.5 GB, 0.625 GB a day
    const daily = ["1 GB per day, then reduced speed"];
    const fits = plansThatFit(
      [
        plan({ slug: "too-short", dataMb: 10240, validityDays: 7, priceMinor: 1 }),
        plan({ slug: "too-small", dataMb: 5120, validityDays: 30, priceMinor: 2 }),
        plan({ slug: "daily-one-day", features: daily, validityDays: 1, priceMinor: 3 }),
        plan({ slug: "draft", dataMb: 10240, validityDays: 30, priceMinor: 4, status: "draft" }),
        plan({ slug: "ten", dataMb: 10240, validityDays: 30, priceMinor: 910 }),
        plan({ slug: "daily-ten-days", features: daily, validityDays: 10, priceMinor: 700 }),
        plan({ slug: "unlimited", dataMb: 999 * 1024, validityDays: 30, priceMinor: 3000 }),
      ],
      estimate,
      10,
    );
    expect(fits.map((item) => item.slug)).toEqual(["daily-ten-days", "ten", "unlimited"]);
  });

  it("shows two look-alike plans once, at the lower price", () => {
    const estimate = estimateData({ days: 7, usage: "medium", video: 0 });
    const same = { dataMb: 5120, validityDays: 30 };
    const fits = plansThatFit(
      [plan({ slug: "a", ...same, priceMinor: 300 }), plan({ slug: "b", ...same, priceMinor: 262 }), plan({ slug: "c", dataMb: 10240, validityDays: 30, priceMinor: 448 })],
      estimate,
      7,
    );
    expect(fits.map((item) => item.slug)).toEqual(["b", "c"]);
  });

  it("is in the sitemap", () => {
    expect(SITEMAP_STATIC_PATHS).toContain("/data-calculator");
  });
});
