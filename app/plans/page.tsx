import type { Metadata } from "next";
import { getDb } from "@/lib/db/client";
import { getDestinations, getPlans, getRegions, parsePlanSort } from "@/lib/catalog";
import { FilterBar } from "@/components/filter-bar";
import { PlanCard } from "@/components/plan-card";
import { EmptyState } from "@/components/empty-state";
import { PlayListSwitch } from "@/components/app-play-list";
import { androidPurchaseMode } from "@/lib/android-app";
import type { PlanSummary } from "@/lib/catalog";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { absoluteLocalizedUrl } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/config";
import { collectionSchema } from "@/lib/page-schema";
import { JsonLd } from "@/components/json-ld";
import { resolvePlanSearch } from "@/lib/plan-search";
import {
  demoPlan,
  demoPlanMatchesFilters,
  demoProductEnabled,
} from "@/lib/demo-plan";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: "/plans",
    title: t("catalog.metaPlansTitle"),
    description: t("catalog.metaPlansDescription"),
  });
}

interface SearchParams {
  q?: string;
  destination?: string;
  region?: string;
  maxPrice?: string;
  minDataMb?: string;
  minValidityDays?: string;
  sort?: string;
}

function numeric(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export default async function PlansPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const { t, href, locale } = await getI18n();
  const db = await getDb();
  const [regions, destinations] = await Promise.all([getRegions(db), getDestinations(db)]);
  const maxPrice = numeric(params.maxPrice);
  const minDataMb = numeric(params.minDataMb);
  const minValidityDays = numeric(params.minValidityDays);
  // "uk", "dubai" or "turky" mean a country: list its plans instead of matching the letters.
  const search = resolvePlanSearch(
    params.q ?? "",
    destinations,
    new Map(regions.map((region) => [region.slug, t(`region.${region.slug}`)])),
  );
  const found = search.best ? [search.best] : search.destinations;
  const filters = {
    ...(found.length
      ? { destinationIds: found.map((destination) => destination.id), maxDataMb: search.dataMb?.max }
      : { q: params.q }),
    destination: params.destination,
    region: params.region,
    maxPrice,
    minDataMb: Math.max(minDataMb ?? 0, found.length ? (search.dataMb?.min ?? 0) : 0) || undefined,
    minValidityDays,
    sort: parsePlanSort(params.sort),
    limit: 60,
  };
  // Android app (play_billing): its own list of plans in the Google Play list.
  const playMode = androidPurchaseMode() === "play_billing";
  const [dbPlans, appPlans] = await Promise.all([
    getPlans(db, filters),
    playMode ? getPlans(db, { ...filters, appOnly: true }) : Promise.resolve([] as PlanSummary[]),
  ]);
  const includeDemo =
    demoProductEnabled() &&
    demoPlanMatchesFilters({
      q: params.q,
      destination: params.destination,
      region: params.region,
      maxPrice,
      minDataMb,
      minValidityDays,
    });
  const plans = includeDemo
    ? params.sort === "price_desc" || params.sort === "data_desc"
      ? [...dbPlans, demoPlan]
      : [demoPlan, ...dbPlans]
    : dbPlans;

  return (
    <>
      <JsonLd
        data={collectionSchema({
          title: t("catalog.metaPlansTitle"),
          description: t("catalog.metaPlansDescription"),
          url: absoluteLocalizedUrl("/plans", locale, siteUrl),
          locale,
          items: dbPlans.map((plan) => ({
            name: plan.name,
            url: absoluteLocalizedUrl(`/plans/${plan.slug}`, locale, siteUrl),
          })),
        })}
      />
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("catalog.plansEyebrow")}</p>
          <h1>{t("catalog.plansTitle")}</h1>
          <p className="lead" data-app-trim="">{t("catalog.plansLead")}</p>
        </div>
      </div>

      <FilterBar
        regions={regions}
        destinations={destinations}
        values={{
          q: params.q,
          destination: params.destination,
          region: params.region,
          maxPrice: params.maxPrice,
          minDataMb: params.minDataMb,
          minValidityDays: params.minValidityDays,
          sort: params.sort,
        }}
      />

      {playMode ? <PlayListSwitch web={planList(plans)} app={planList(appPlans)} /> : planList(plans)}
    </>
  );

  function planList(list: PlanSummary[]) {
    return (
      <>
        <div className="section-tight">
          <p className="muted small" role="status">
            {list.length === 1 ? t("catalog.onePlanShown") : t("catalog.plansShown", { count: list.length })}
          </p>
        </div>

        {/* Read by search engines and screen readers only: the cards below are h3. */}
        {list.length > 0 ? <h2 className="visually-hidden">{t("catalog.plansEyebrow")}</h2> : null}
        {list.length > 0 ? (
          <div className="grid grid-3">
            {list.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </div>
        ) : (
          <EmptyState
            title={t("catalog.noPlansTitle")}
            action={{ href: href("/plans"), label: t("catalog.clearFilters") }}
          >
            {t("catalog.noPlansBody")}
          </EmptyState>
        )}
      </>
    );
  }
}
