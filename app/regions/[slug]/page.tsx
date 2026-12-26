import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { getDestinationsForRegion, getPlans, getRegionBySlug } from "@/lib/catalog";
import { DestinationCard } from "@/components/destination-card";
import { PlanCard } from "@/components/plan-card";
import { EditorialGuideCard } from "@/components/blog/editorial-guide-card";
import { editorialForRegion } from "@/lib/editorial";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { absoluteLocalizedUrl, localizedCountryName } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/config";
import { collectionSchema } from "@/lib/page-schema";
import { JsonLd } from "@/components/json-ld";
import { PlayCount, PlayListSwitch } from "@/components/app-play-list";
import { androidPurchaseMode } from "@/lib/android-app";
import type { PlanSummary } from "@/lib/catalog";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { t } = await getI18n();
  const db = await getDb();
  const region = await getRegionBySlug(db, slug);
  if (!region) notFound();
  const regionName = t(`region.${region.slug}`);
  return localizedMetadata({
    path: `/regions/${region.slug}`,
    title: t("regions.searchRegionTitle", { region: regionName }),
    description: t("regions.searchRegionDescription", { region: regionName }),
  });
}

export default async function RegionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t, href, locale } = await getI18n();
  const db = await getDb();
  const region = await getRegionBySlug(db, slug);
  if (!region) notFound();
  const regionName = t(`region.${region.slug}`);
  const regionDescription =
    locale === "en"
      ? region.description
      : t("regions.metaRegionDescription", { region: regionName });
  const guide = editorialForRegion(region.slug);
  // Android app (play_billing): plans in the Google Play list only, with their own counts.
  const playMode = androidPurchaseMode() === "play_billing";
  const [destinations, plans, appPlans] = await Promise.all([
    getDestinationsForRegion(db, region.slug),
    getPlans(db, { region: region.slug, limit: 12 }),
    playMode ? getPlans(db, { region: region.slug, limit: 12, appOnly: true }) : Promise.resolve([] as PlanSummary[]),
  ]);
  const totalPlanCount = destinations.reduce((sum, d) => sum + (d.planCount ?? 0), 0);
  const appDestinations = destinations.filter((d) => (d.appPlanCount ?? d.planCount) > 0);
  const appTotalPlanCount = appDestinations.reduce((sum, d) => sum + (d.appPlanCount ?? d.planCount), 0);
  const plansBadge = (shown: number, total: number) =>
    total > shown ? t("regions.plansBadgeOf", { shown, total }) : t("catalog.plansBadge", { count: shown });
  const planGrid = (list: PlanSummary[]) => (
    <div className="grid grid-3">
      {list.map((plan) => (
        <PlanCard key={plan.id} plan={plan} />
      ))}
    </div>
  );

  return (
    <>
      <JsonLd
        data={collectionSchema({
          title: t("regions.metaRegionTitle", { region: regionName }),
          description: t("regions.searchRegionDescription", { region: regionName }),
          url: absoluteLocalizedUrl(`/regions/${region.slug}`, locale, siteUrl),
          locale,
          items: destinations.map((destination) => ({
            name: localizedCountryName(destination.countryCode, locale, destination.name),
            url: absoluteLocalizedUrl(`/destinations/${destination.slug}`, locale, siteUrl),
          })),
        })}
      />
      <nav aria-label="Breadcrumb">
        <ol className="breadcrumbs">
          <li>
            <Link href={href("/destinations")}>{t("regions.breadcrumbDestinations")}</Link>
          </li>
          <li aria-current="page">{regionName}</li>
        </ol>
      </nav>
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("regions.regionEyebrow")}</p>
          <h1>{t("regions.metaRegionTitle", { region: regionName })}</h1>
          <p className="lead">{regionDescription}</p>
          {guide ? (
            <EditorialGuideCard
              article={guide}
              href={href}
              eyebrow={t("blog.guideEyebrow")}
              linkLabel={t("blog.readGuide")}
            />
          ) : null}
          <div className="pill-row">
            <span className="badge badge-neutral">
              <PlayCount
                web={t("home.explorer.destinationsCount", { count: destinations.length })}
                app={t("home.explorer.destinationsCount", { count: appDestinations.length })}
              />
            </span>
            <span className="badge badge-neutral">
              <PlayCount
                web={plansBadge(plans.length, totalPlanCount)}
                app={plansBadge(appPlans.length, appTotalPlanCount)}
              />
            </span>
          </div>
        </div>
      </div>

      <section className="section" aria-labelledby="region-destinations">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t("nav.countries")}</p>
            <h2 id="region-destinations">{t("regions.chooseCountry")}</h2>
          </div>
        </div>
        <div className="grid grid-4">
          {destinations.map((destination) => (
            <DestinationCard key={destination.id} destination={destination} />
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="region-plans">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t("regions.plansEyebrow")}</p>
            <h2 id="region-plans">{t("regions.plansAcross", { region: regionName })}</h2>
          </div>
          <Link className="button button-ghost" href={href(`/plans?region=${region.slug}`)}>
            {t("regions.seeAllPlans")}
          </Link>
        </div>
        {playMode ? <PlayListSwitch web={planGrid(plans)} app={planGrid(appPlans)} /> : planGrid(plans)}
      </section>
    </>
  );
}
