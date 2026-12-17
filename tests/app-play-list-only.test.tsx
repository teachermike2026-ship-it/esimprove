/**
 * Android app (play_billing) shows only plans in the Google Play list (953):
 * plan cards, destination cards, counts, lists, search and filters hide the
 * others in the app, and a plan page outside the list sends the app to the
 * destination (or home). The website markup keeps every plan visible.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { DatabaseHandle } from "@/lib/db/client";
import { plans as plansTable } from "@/lib/db/schema";
import type { DestinationSummary, PlanSummary } from "@/lib/catalog";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { createTranslator } from "@/lib/i18n/translate";
import { playCatalogueProductIds } from "@/lib/play-billing/play-catalogue";
import {
  appPlanSlugs,
  appRedirectForUnlistedPlan,
  countAppPlans,
  isPlanSoldInApp,
} from "@/lib/play-billing/app-listing";
import { makeTestDb } from "./helpers/db";

const LOCALES = ["en", "fr", "es", "ar"] as const;
type Locale = (typeof LOCALES)[number];
const i18nState: { locale: Locale } = { locale: "en" };

vi.mock("@/lib/i18n/server", () => ({
  getI18n: async () => ({
    locale: i18nState.locale,
    t: createTranslator(getDictionary(i18nState.locale)),
    href: (p: string) => (i18nState.locale === "en" ? p : `/${i18nState.locale}${p === "/" ? "" : p}`),
  }),
}));
vi.mock("@/app/actions/cart", () => ({ addToCartAction: async () => undefined }));

const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");

function plan(slug: string): PlanSummary {
  return {
    id: slug,
    slug,
    name: slug,
    destinationId: "d-fr",
    destinationName: "France",
    destinationSlug: "france",
    countryCode: "FR",
    regionName: "Europe",
    regionSlug: "europe",
    accent: "blue",
    supplierKey: "esimaccess",
    supplierProductId: slug,
    dataMb: 3072,
    validityDays: 15,
    costMinor: 0,
    markupBps: 0,
    priceMinor: 900,
    currency: "USD",
    taxBps: 0,
    coverageSummary: "",
    networkSummary: "",
    description: "",
    features: [],
    status: "published",
    isDemo: false,
  };
}

function destination(slug: string, planCount: number, appPlanCount: number): DestinationSummary {
  return {
    id: slug,
    slug,
    countryCode: "CN",
    name: slug,
    summary: "",
    description: "",
    popular: false,
    regionId: "r",
    regionName: "Asia",
    regionSlug: "asia",
    accent: "blue",
    planCount,
    appPlanCount,
    fromPriceMinor: 500,
  };
}

const LISTED = "esim-fr-3-15";
const UNLISTED = "esim-ad-1-7";

describe("the Play list", () => {
  it("has one plan per Google Play product: 953 plans, all sold in the app", () => {
    expect(appPlanSlugs()).toHaveLength(playCatalogueProductIds().size);
    expect(appPlanSlugs()).toHaveLength(953);
    expect(appPlanSlugs().every(isPlanSoldInApp)).toBe(true);
    expect(appPlanSlugs()).toContain(LISTED);
    expect(appPlanSlugs()).toContain("esim-ad-10-30"); // sold under its _v2 product ID
    expect(appPlanSlugs()).not.toContain(UNLISTED);
    expect(appPlanSlugs()).not.toContain("esim-nc-20-30");
  });

  it("counts only plans shown in the app, and sends a non-listed plan to its destination or home", () => {
    expect(countAppPlans([plan(LISTED), plan(UNLISTED), plan("esim-fr-1-daily")])).toBe(1);
    expect(appRedirectForUnlistedPlan("france", 3)).toBe("/destinations/france");
    expect(appRedirectForUnlistedPlan("china-mainland-hk", 0)).toBe("/");
  });
});

describe("app-only styles", () => {
  const css = source("app/android-app-play-list.css");

  it("act only in the app with Google Play billing, and the layout loads them", () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((rule) => rule.split("{")[0]!.trim()).filter(Boolean);
    for (const rule of rules.filter((r) => r.includes("[data-play-"))) {
      for (const selector of rule.split(",")) expect(selector.trim()).toMatch(/^html\[data-app-billing="play"\] /);
    }
    expect(css).toMatch(/\[data-play-unlisted\],\s*html\[data-app-billing="play"\] \[data-play-web\] \{\s*display: none !important;/);
    expect(source("app/layout.tsx")).toContain('import "./android-app-play-list.css";');
  });
});

describe("cards", () => {
  it("plan cards: a listed plan says Buy now; a non-listed plan is marked hidden in the app", async () => {
    const { PlanCard } = await import("@/components/plan-card");
    for (const locale of LOCALES) {
      i18nState.locale = locale;
      const buyNow = getDictionary(locale)["catalog.buyNow"];
      const listed = renderToStaticMarkup(await PlanCard({ plan: plan(LISTED) }));
      expect(listed).not.toContain("data-play-unlisted");
      expect(listed).toContain(`<span data-plan-buy="">${buyNow}</span>`);
      const unlisted = renderToStaticMarkup(await PlanCard({ plan: plan(UNLISTED) }));
      expect(unlisted).toMatch(/<article[^>]*data-play-unlisted=""/);
    }
    i18nState.locale = "en";
  });

  it("destination cards: app count next to the website count; a destination without app plans is hidden in the app", async () => {
    const { DestinationCard } = await import("@/components/destination-card");
    for (const locale of LOCALES) {
      i18nState.locale = locale;
      const t = createTranslator(getDictionary(locale));
      const some = renderToStaticMarkup(await DestinationCard({ destination: destination("japan", 12, 3) }));
      expect(some).not.toContain("data-play-unlisted");
      expect(some).toContain(`<span data-play-web="">${t("catalog.destinationPlanCount", { count: 12 })}</span>`);
      expect(some).toContain(`<span data-play-only="inline" hidden="">${t("catalog.destinationPlanCount", { count: 3 })}</span>`);
      const none = renderToStaticMarkup(await DestinationCard({ destination: destination("china-mainland-hk", 9, 0) }));
      expect(none).toMatch(/<article[^>]*data-play-unlisted=""/);
    }
    i18nState.locale = "en";
  });
});

describe("pages", () => {
  it("plan page: outside the Play list, the app goes to the destination or home; related plans are filtered", () => {
    const page = source("app/plans/[slug]/page.tsx");
    expect(page).toContain("appRedirectForUnlistedPlan(plan.destinationSlug, countAppPlans(related))");
    expect(page).toContain("{appRedirect ? <AppUnlistedRedirect target={appRedirect} /> : null}");
    expect(page).toMatch(/const appRedirect = playNotInApp\s*\?/);
    expect(page).toContain('data-play-unlisted={isPlanSoldInApp(item.slug) ? undefined : ""}');
  });

  it("destination page: app plan count, app-only 'more in region', and home for a destination without app plans", () => {
    const page = source("app/destinations/[slug]/page.tsx");
    expect(page).toContain('app={t("catalog.plansBadge", { count: appPlanCount })}');
    expect(page).toContain("appOtherDestinations.slice(0, 4)");
    expect(page).toContain('data-play-only="flex" hidden data-dest-regional-app=""');
    // "At a glance" ranges and "Which eSIM should I choose?" picks come from the app's plans in the app.
    expect(page).toContain("const appFacts = destinationFacts(plans.filter((plan) => isPlanSoldInApp(plan.slug)));");
    expect(page).toContain("<PlayCount web={dataRange(facts)} app={dataRange(appFacts)} />");
    expect(page).toContain('{ list: appPicks, marks: { "data-play-only": "block", hidden: true } }');
    expect(page).toContain("filter((group) => (group.appPlanCount ?? group.planCount) > 0)");
    expect(page).toContain('appPlanCount === 0 && androidPurchaseMode() === "play_billing" ? <AppUnlistedRedirect target={href("/")} />');
  });

  it("plans, search and region pages: their own list of Play plans in the app", () => {
    for (const file of ["app/plans/page.tsx", "app/search/page.tsx", "app/regions/[slug]/page.tsx"]) {
      const page = source(file);
      expect(page, file).toContain("appOnly: true");
      expect(page, file).toContain("<PlayListSwitch");
    }
  });

  it("search box and filters: destinations without app plans are left out in the app", () => {
    expect(source("app/page.tsx")).toContain("destination.appPlanCount > 0");
    const filters = source("components/filter-bar.tsx");
    expect(filters).toContain("data-play-unlisted=");
    expect(filters).toContain("<AppHideUnlistedOptions />");
  });
});

describe("redirect and list switch components", () => {
  it("render nothing visible on the website", async () => {
    const { AppUnlistedRedirect, PlayListSwitch } = await import("@/components/app-play-list");
    const cover = renderToStaticMarkup(<AppUnlistedRedirect target="/fr/destinations/france" />);
    expect(cover).toContain('data-play-only="block"');
    expect(cover).toContain("hidden");
    const both = renderToStaticMarkup(<PlayListSwitch web={<p>web</p>} app={<p>app</p>} />);
    expect(both).toBe('<div data-play-web=""><p>web</p></div><div data-play-only="block" hidden=""><p>app</p></div>');
  });
});

describe("catalogue reads", () => {
  let handle: DatabaseHandle;
  beforeAll(async () => {
    handle = await makeTestDb();
    // Demo plans have demo slugs; give one France plan a real Play-listed slug.
    await handle.db.update(plansTable).set({ slug: LISTED }).where(eq(plansTable.slug, "france-5000mb-15d"));
  }, 180_000);
  afterAll(async () => {
    await handle.close();
  });

  it("count plans in the app per destination, and list only those with appOnly", async () => {
    const { getDestinations, getPlans } = await import("@/lib/catalog");
    const destinations = await getDestinations(handle.db);
    const france = destinations.find((d) => d.slug === "france")!;
    expect(france.planCount).toBe(3);
    expect(france.appPlanCount).toBe(1);
    expect(destinations.find((d) => d.slug === "spain")!.appPlanCount).toBe(0);

    const all = await getPlans(handle.db);
    expect(all.length).toBeGreaterThan(1);
    const appOnly = await getPlans(handle.db, { appOnly: true });
    expect(appOnly.map((p) => p.slug)).toEqual([LISTED]);
    expect(await getPlans(handle.db, { region: "europe", appOnly: true, limit: 12 })).toHaveLength(1);
    expect(await getPlans(handle.db, { q: "Spain", appOnly: true, limit: 40 })).toHaveLength(0);
  });
});

describe("early redirect script", () => {
  it("leaves only in the app with Google Play billing, keeps app mode, and runs first on both pages", async () => {
    const { appUnlistedRedirectScript } = await import("@/components/app-play-redirect-script");
    const script = appUnlistedRedirectScript("/fr/destinations/morocco");
    expect(script).toContain('getAttribute("data-app-billing")==="play"');
    expect(script).toContain('location.replace("/fr/destinations/morocco?source=android-app")');
    const plan = source("app/plans/[slug]/page.tsx");
    expect(plan.indexOf("<AppUnlistedRedirectScript target={appRedirect} nonce={nonce} />")).toBeLessThan(
      plan.indexOf("JSON.stringify(breadcrumbJsonLd)"),
    );
    const dest = source("app/destinations/[slug]/page.tsx");
    expect(dest).toContain('<AppUnlistedRedirectScript target={href("/")} nonce={nonce} />');
  });
});

describe("install steps in Arabic", () => {
  it("name the SIM manager without the word for card (the app shows no payment-card wording)", () => {
    const ar = getDictionary("ar");
    for (const [key, value] of Object.entries(ar)) {
      if (key.startsWith("dest.install")) expect(value, key).not.toMatch(/بطاق/);
    }
    expect(ar["dest.installAndroid1"]).toContain("مدير SIM");
  });
});
