import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WHATSAPP_NUMBER, whatsappNumber } from "@/lib/config";
import {
  canonicalBundleName,
  canonicalCountryName,
  canonicalDestinationName,
  canonicalDestinationSummary,
} from "@/lib/destination-names";
import { convertMinor, displayPrice, parseDisplayCurrency } from "@/lib/display-currency";
import { bestValuePlanId, planIncludes } from "@/lib/plan-includes";
import { estimateGb } from "@/components/data-calculator";
import { daysLeft } from "@/lib/my-esims";
import { localizedBundleName } from "@/lib/i18n/bundle-names";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { en } from "@/lib/i18n/dictionaries/en";

describe("destination names", () => {
  it("uses one spelling for Åland Islands", () => {
    expect(canonicalCountryName("AX", "Aland Islands")).toBe("Åland Islands");
    expect(canonicalCountryName("AX", "Åland Islands")).toBe("Åland Islands");
  });

  it("keeps supplier country names that differ by more than accents", () => {
    expect(canonicalCountryName("BA", "Bosnia & Herzegovina")).toBe("Bosnia & Herzegovina");
    expect(canonicalCountryName("TR", "Turkey")).toBe("Turkey");
  });

  it("names bundles by their real coverage count", () => {
    expect(canonicalBundleName("Global139", 127)).toBe("Global (127 countries)");
    expect(canonicalBundleName("Global (120+ areas)", 117)).toBe("Global (117 countries)");
    expect(canonicalBundleName("Asia-20", 20)).toBe("Asia (20 countries)");
    expect(canonicalBundleName("AUKUS(3 countries)", 3)).toBe("AUKUS (3 countries)");
    expect(canonicalBundleName("Caribbean (20+ areas)", 25)).toBe("Caribbean (25 countries)");
  });

  it("leaves bundle names without a count unchanged", () => {
    expect(canonicalBundleName("Ireland & UK", 2)).toBe("Ireland & UK");
    expect(canonicalBundleName("China (mainland HK Macao)", 3)).toBe("China (mainland HK Macao)");
  });

  it("dispatches on the destination code", () => {
    expect(canonicalDestinationName("AX", "Aland Islands")).toBe("Åland Islands");
    expect(canonicalDestinationName("GL-139", "Global139", ["FR", "DE", "ES"])).toBe("Global (3 countries)");
  });

  it("fixes names and counts inside supplier summaries", () => {
    expect(canonicalDestinationSummary("eSIM data plans for Aland Islands.", "Aland Islands", "Åland Islands")).toBe(
      "eSIM data plans for Åland Islands.",
    );
    expect(canonicalDestinationSummary("One eSIM for 139 countries.", "Global139", "Global (127 countries)", new Array(127).fill("FR"))).toBe(
      "One eSIM for 127 countries.",
    );
  });

  it("translates canonical bundle names", () => {
    expect(localizedBundleName("Global (127 countries)", "fr")).toBe("Monde (127 pays)");
    expect(localizedBundleName("Global (127 countries)", "es")).toBe("Global (127 países)");
    expect(localizedBundleName("Europe (31 areas)", "fr")).toBe("Europe (31 zones)");
  });
});

describe("display currency", () => {
  it("only accepts the supported currencies", () => {
    expect(parseDisplayCurrency("eur")).toBe("EUR");
    expect(parseDisplayCurrency("GBP")).toBe("USD");
    expect(parseDisplayCurrency(undefined)).toBe("USD");
  });

  it("converts USD minor units for display", () => {
    expect(convertMinor(1000, "USD", "USD")).toBe(1000);
    expect(convertMinor(1000, "USD", "EUR")).toBe(860);
    expect(convertMinor(1000, "USD", "VND")).toBe(263_000);
    expect(convertMinor(1000, "XYZ", "EUR")).toBeNull();
  });

  it("marks converted prices as approximate and keeps the charged amount", () => {
    const usd = displayPrice(409, "USD", "USD");
    expect(usd).toEqual({ text: "$4.09", charged: "$4.09", approximate: false });
    const eur = displayPrice(409, "USD", "EUR");
    expect(eur.approximate).toBe(true);
    expect(eur.text.startsWith("≈ ")).toBe(true);
    expect(eur.charged).toBe("$4.09");
  });
});

type TestPlan = Parameters<typeof bestValuePlanId>[0][number];

function plan(partial: Partial<TestPlan> & { id: string }): TestPlan {
  return {
    priceMinor: 1000,
    dataMb: 1024,
    validityDays: 7,
    features: ["1 GB total data", "Data only (no SMS or calls)"],
    supplierFacts: { speed: "4G/5G", smsStatus: 0, dataType: 1 },
    ...partial,
  };
}

describe("plan includes", () => {
  it("states only what the supplier states", () => {
    const facts = planIncludes(plan({ id: "a" }));
    expect(facts).toEqual({ speed: "4G/5G", hotspot: "unknown", callsSms: "no", topUp: "not_offered", daily: false });
  });

  it("keeps calls unknown when the supplier does not say data only", () => {
    const facts = planIncludes(plan({ id: "a", features: ["1 GB total data"], supplierFacts: { speed: null, smsStatus: null, dataType: 1 } }));
    expect(facts.callsSms).toBe("unknown");
    expect(facts.speed).toBeNull();
  });

  it("reads the speed from features when metadata is missing", () => {
    expect(planIncludes(plan({ id: "a", features: ["Network: 4G"], supplierFacts: undefined })).speed).toBe("4G");
  });

  it("labels exactly one best-value plan: lowest price per GB for trips of 7+ days", () => {
    const plans = [
      plan({ id: "cheap-daily", priceMinor: 300, dataMb: 1024, validityDays: 1, supplierFacts: { speed: null, smsStatus: 0, dataType: 2 } }),
      plan({ id: "short", priceMinor: 500, dataMb: 5 * 1024, validityDays: 1 }),
      plan({ id: "week", priceMinor: 1000, dataMb: 5 * 1024, validityDays: 7 }),
      plan({ id: "month", priceMinor: 3000, dataMb: 20 * 1024, validityDays: 30 }),
      plan({ id: "unlimited", priceMinor: 2000, dataMb: 999 * 1024, validityDays: 30 }),
    ];
    // week: 2.00 per GB, month: 1.50 per GB; daily, 1-day and unlimited plans are not candidates.
    expect(bestValuePlanId(plans)).toBe("month");
  });

  it("returns null when no plan has a comparable per-GB price", () => {
    expect(bestValuePlanId([plan({ id: "small", dataMb: 500 })])).toBeNull();
  });
});

describe("data calculator", () => {
  it("estimates whole GB from trip length and usage", () => {
    expect(estimateGb(7, "light")).toBe(2);
    expect(estimateGb(7, "medium")).toBe(4);
    expect(estimateGb(14, "heavy")).toBe(21);
    expect(estimateGb(0, "light")).toBe(1);
  });
});

describe("my eSIMs", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  it("counts days left from activation plus validity", () => {
    expect(daysLeft({ activatedAt: new Date("2026-12-05T12:00:00Z"), validityDays: 7 }, now)).toBe(5);
    expect(daysLeft({ activatedAt: new Date("2026-11-01T00:00:00Z"), validityDays: 7 }, now)).toBe(0);
  });
  it("does not guess before activation", () => {
    expect(daysLeft({ activatedAt: null, validityDays: 7 }, now)).toBeNull();
  });
});

describe("storefront copy", () => {
  it("uses Destinations in the menu and Starting from on cards", () => {
    expect(en["nav.countries"]).toBe("Destinations");
    expect(en["home.explorer.priceFrom"]).toBe("Starting from");
  });

  it("has singular and plural day labels in every language", () => {
    for (const dictionary of Object.values(dictionaries)) {
      expect(dictionary["unit.day"]).toContain("{count}");
      expect(dictionary["unit.days"]).toContain("{count}");
    }
    expect(en["unit.day"].replace("{count}", "1")).toBe("1 day");
  });
});

describe("WhatsApp support number", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the built-in support line when WHATSAPP_NUMBER is unset", () => {
    vi.stubEnv("WHATSAPP_NUMBER", "");
    expect(whatsappNumber()).toBe(DEFAULT_WHATSAPP_NUMBER);
    expect(DEFAULT_WHATSAPP_NUMBER).toBe("66830612384");
  });

  it("lets WHATSAPP_NUMBER override it and strips formatting", () => {
    vi.stubEnv("WHATSAPP_NUMBER", "+212 600-000000");
    expect(whatsappNumber()).toBe("212600000000");
  });
});
