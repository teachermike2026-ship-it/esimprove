import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import {
  getCatalogSyncTimestamp,
  getDestinationBySlug,
  getDestinationsForRegion,
  getMultiCountryPlansCovering,
  getPlansForDestination,
  type PlanSummary,
} from "@/lib/catalog";
import { destinationFacts } from "@/lib/destination-facts";
import { DestinationCard } from "@/components/destination-card";
import { DestinationFlag } from "@/components/country-flag";
import { EditorialGuideCard } from "@/components/blog/editorial-guide-card";
import { PlanExplorer, type ExplorerPlan } from "@/components/plan-explorer";
import { TrustStrip } from "@/components/trust-strip";
import { ArrowRight, SignalIcon } from "@/components/icons";
import { editorialForDestination } from "@/lib/editorial";
import { formatData, formatMoney, isUnlimitedData, pricePerGbMinor } from "@/lib/money";
import { bestValuePlanId, planIncludes } from "@/lib/plan-includes";
import { canonicalDestinationName } from "@/lib/destination-names";
import { isLocalDemoPlan } from "@/lib/demo-plan";
import { siteUrl } from "@/lib/config";
import { absoluteLocalizedUrl, localizedCountryName, type Locale } from "@/lib/i18n/config";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { getI18n } from "@/lib/i18n/server";
import { getPriceFormatter } from "@/lib/display-currency-server";

function coverageOf(plans: PlanSummary[]): string[] {
  return [...new Set(plans.flatMap((plan) => plan.coverage ?? []))];
}

/** Localized display name, using the same canonical name as destination cards. */
function destinationDisplayName(
  destination: { countryCode: string; name: string },
  plans: PlanSummary[],
  locale: Locale,
): string {
  const canonical = canonicalDestinationName(destination.countryCode, destination.name, coverageOf(plans));
  return localizedCountryName(destination.countryCode, locale, canonical);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { t, locale } = await getI18n();
  const db = await getDb();
  const row = await getDestinationBySlug(db, slug);
  if (!row) notFound();
  const plans = await getPlansForDestination(db, row.destination.id);
  const facts = destinationFacts(plans);
  const country = destinationDisplayName(row.destination, plans, locale);
  return localizedMetadata({
    path: `/destinations/${row.destination.slug}`,
    title: facts
      ? t("dest.seoTitle", { country, price: formatMoney(facts.fromPriceMinor, facts.currency) })
      : t("catalog.destinationTitle", { country }),
    description: facts
      ? t("dest.metaDescription", {
          country,
          count: facts.planCount,
          price: formatMoney(facts.fromPriceMinor, facts.currency),
          minData: formatData(facts.minDataMb, t("common.unlimited")),
          maxData: formatData(facts.maxDataMb, t("common.unlimited")),
          minDays: facts.minValidityDays,
          maxDays: facts.maxValidityDays,
        })
      : row.destination.summary || t("catalog.destinationSummary", { country }),
    openGraph: {
      images: [
        {
          url: `${siteUrl}/og/destination/${row.destination.slug}`,
          width: 1200,
          height: 630,
          alt: t("catalog.destinationTitle", { country }),
        },
      ],
    },
  });
}

export default async function DestinationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { t, href, locale, days, plans: plansLabel } = await getI18n();
  const db = await getDb();
  const row = await getDestinationBySlug(db, slug);
  if (!row) notFound();
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  const [plans, regionDestinations, lastSyncedAt, prices] = await Promise.all([
    getPlansForDestination(db, row.destination.id),
    getDestinationsForRegion(db, row.region.slug),
    getCatalogSyncTimestamp(db),
    getPriceFormatter(),
  ]);
  const otherDestinations = regionDestinations.filter((item) => item.id !== row.destination.id);
  const facts = destinationFacts(plans);
  const covering = await getMultiCountryPlansCovering(db, row.destination.countryCode, row.destination.id);
  const country = destinationDisplayName(row.destination, plans, locale);
  const regionName = t(`region.${row.region.slug}`);
  const coverage = coverageOf(plans);
  const destinationDescription =
    coverage.length > 1
      ? t("catalog.bundleSummary", { count: coverage.length })
      : t("catalog.destinationSummary", { country });
  const guide = editorialForDestination(row.destination.slug);
  const currency = facts?.currency ?? "USD";
  const money = (minor: number) => formatMoney(minor, currency);
  const range = (min: number, max: number) => (min === max ? days(min) : t("dest.daysRange", { min, max }));

  // One sortable table of every published plan; "Best value" goes to exactly one.
  const bestId = bestValuePlanId(plans);
  const explorerPlans: ExplorerPlan[] = plans.map((plan) => {
    const includes = planIncludes(plan);
    const perGb = includes.daily ? null : pricePerGbMinor(plan.priceMinor, plan.dataMb);
    return {
      id: plan.id,
      slug: plan.slug,
      dataMb: plan.dataMb,
      dataLabel: formatData(plan.dataMb, t("common.unlimited")),
      validityDays: plan.validityDays,
      priceMinor: plan.priceMinor,
      priceText: prices.price(plan.priceMinor, plan.currency),
      perGbMinor: perGb,
      perGbText: perGb === null ? null : prices.price(perGb, plan.currency),
      daily: includes.daily,
      unlimited: isUnlimitedData(plan.dataMb),
      bestValue: plan.id === bestId,
      demo: isLocalDemoPlan(plan),
    };
  });

  // What the plans include, from supplier data only (see lib/plan-includes.ts).
  const includes = plans.map(planIncludes);
  const speeds = [...new Set(includes.map((item) => item.speed).filter((value): value is string => Boolean(value)))];
  const speedText =
    speeds.length === 0
      ? t("includes.speedUnknown")
      : speeds.length === 1
        ? speeds[0]!
        : t("includes.varies", { values: speeds.join(", ") });
  const allNoCalls = includes.length > 0 && includes.every((item) => item.callsSms === "no");
  const someNoCalls = includes.some((item) => item.callsSms === "no");

  // Short answers generated only from the catalog facts shown on this page.
  const faq: Array<{ q: string; a: string; device?: boolean }> = [];
  if (facts) {
    faq.push({
      q: t("dest.faqPriceQ", { country }),
      a: t("dest.faqPriceA", {
        country,
        count: facts.planCount,
        price: money(facts.fromPriceMinor),
        cheapest: `${formatData(facts.cheapest.dataMb, t("common.unlimited"))} · ${days(facts.cheapest.validityDays)}`,
      }),
    });
    faq.push({
      q: t("dest.faqNetworkQ", { country }),
      a: `${
        facts.networks.length
          ? t("dest.faqNetworkA", { country, networks: facts.networks.join(", ") })
          : t("dest.faqNetworkANone", { country })
      } ${facts.has5G ? t("dest.faq5GYes") : t("dest.faq5GNo")}`,
    });
    faq.push({
      q: t("dest.faqPhoneQ", { country }),
      a: allNoCalls ? t("dest.faqPhoneAAll") : t("dest.faqPhoneASome"),
    });
    const validity =
      facts.validityStartsOnConnection === facts.planCount
        ? t("dest.faqValidityAConnect", { country })
        : facts.validityStartsOnInstall === facts.planCount
          ? t("dest.faqValidityAInstall")
          : t("dest.faqValidityAMixed");
    faq.push({
      q: t("dest.faqValidityQ", { country }),
      a: facts.activationWindowDays
        ? `${validity} ${t("dest.faqActivationWindow", { days: facts.activationWindowDays })}`
        : validity,
    });
    faq.push({ q: t("dest.faqDeliveryQ", { country }), a: t("dest.faqDeliveryA") });
    faq.push({ q: t("dest.faqDeviceQ", { country }), a: t("dest.faqDeviceA"), device: true });
  }
  const pageUrl = absoluteLocalizedUrl(`/destinations/${row.destination.slug}`, locale, siteUrl);

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: t("catalog.breadcrumbDestinations"),
        item: absoluteLocalizedUrl("/destinations", locale, siteUrl),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: regionName,
        item: absoluteLocalizedUrl(`/regions/${row.region.slug}`, locale, siteUrl),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: country,
        item: absoluteLocalizedUrl(`/destinations/${row.destination.slug}`, locale, siteUrl),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {facts ? (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "CollectionPage",
                  "@id": `${pageUrl}#collection`,
                  name: t("catalog.destinationTitle", { country }),
                  description: t("dest.metaDescription", {
                    country,
                    count: facts.planCount,
                    price: money(facts.fromPriceMinor),
                    minData: formatData(facts.minDataMb, t("common.unlimited")),
                    maxData: formatData(facts.maxDataMb, t("common.unlimited")),
                    minDays: facts.minValidityDays,
                    maxDays: facts.maxValidityDays,
                  }),
                  url: pageUrl,
                  mainEntity: {
                    "@type": "ItemList",
                    "@id": `${pageUrl}#plans`,
                    itemListElement: plans.slice(0, 10).map((plan, index) => ({
                      "@type": "ListItem",
                      position: index + 1,
                      item: {
                        "@type": "Product",
                        name: plan.name,
                        url: absoluteLocalizedUrl(`/plans/${plan.slug}`, locale, siteUrl),
                        offers: {
                          "@type": "Offer",
                          priceCurrency: plan.currency,
                          price: (plan.priceMinor / 100).toFixed(2),
                          availability: "https://schema.org/InStock",
                        },
                      },
                    })),
                    numberOfItems: facts.planCount,
                  },
                },
                ...(faq.length
                  ? [
                      {
                        "@type": "FAQPage",
                        "@id": `${pageUrl}#faq`,
                        mainEntity: faq.map((item) => ({
                          "@type": "Question",
                          name: item.q,
                          acceptedAnswer: { "@type": "Answer", text: item.a },
                        })),
                      },
                    ]
                  : []),
              ],
            }),
          }}
        />
      ) : null}
      <nav aria-label="Breadcrumb">
        <ol className="breadcrumbs">
          <li>
            <Link href={href("/destinations")}>{t("catalog.breadcrumbDestinations")}</Link>
          </li>
          <li>
            <Link href={href(`/regions/${row.region.slug}`)}>{regionName}</Link>
          </li>
          <li aria-current="page">{country}</li>
        </ol>
      </nav>

      <section className={`card destination-hero accent-${row.region.accent}`}>
        <div className="destination-hero-art" aria-hidden="true">
          <DestinationFlag
            countryCode={row.destination.countryCode}
            name={country}
            coverage={coverage}
            max={6}
            size="lg"
            eager
          />
        </div>
        <div className="destination-hero-copy">
          <p className="eyebrow">{regionName}</p>
          <h1>{t("catalog.destinationTitle", { country })}</h1>
          <p className="lead">{destinationDescription}</p>
          <div className="pill-row">
            <span className="badge badge-neutral">{plansLabel(plans.length)}</span>
            {facts ? (
              <span className="badge badge-neutral" dir="ltr">
                {t("catalog.fromPrice", { price: prices.price(facts.fromPriceMinor, currency) })}
              </span>
            ) : null}
            {facts ? (
              <span className="badge badge-neutral">{range(facts.minValidityDays, facts.maxValidityDays)}</span>
            ) : null}
          </div>
          {prices.converted ? (
            <p className="muted small">{t("currency.note", { currency: prices.currency })}</p>
          ) : null}
          <div className="compat-inline">
            <SignalIcon className="inline-icon" />
            <div>
              <strong>{t("compat.inlineTitle")}</strong>
              <p className="small muted">{t("compat.inlineBody")}</p>
            </div>
            <Link className="button button-ghost button-small" href={href("/compatibility")}>
              {t("compat.inlineLink")} <ArrowRight className="inline-icon" />
            </Link>
          </div>
        </div>
      </section>

      {plans.length > 0 ? (
        <section className="section" id="plans" aria-labelledby="destination-plans">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{t("explorer.eyebrow")}</p>
              <h2 id="destination-plans">{t("explorer.title", { count: plans.length, country })}</h2>
            </div>
          </div>
          <PlanExplorer plans={explorerPlans} country={country} />
        </section>
      ) : null}

      {facts ? (
        <section className="section dest-facts" aria-labelledby="destination-facts">
          <div className="card form">
            <h2 id="destination-facts">{t("dest.factsTitle", { country })}</h2>
            <dl className="meta-list includes-list">
              <div>
                <dt>{t("includes.speed")}</dt>
                <dd>
                  {speedText}
                  {facts.networks.length ? <span className="muted"> · {facts.networks.join(", ")}</span> : null}
                </dd>
              </div>
              <div>
                <dt>{t("includes.callsSms")}</dt>
                <dd>
                  {allNoCalls
                    ? t("includes.noCalls")
                    : someNoCalls
                      ? t("dest.dataOnlySome")
                      : t("includes.unknown")}
                </dd>
              </div>
              <div>
                <dt>{t("includes.hotspot")}</dt>
                <dd>{t("includes.unknown")}</dd>
              </div>
              <div>
                <dt>{t("includes.topUp")}</dt>
                <dd>{t("includes.topUpNo")}</dd>
              </div>
              <div>
                <dt>{t("dest.factValidity")}</dt>
                <dd>
                  {range(facts.minValidityDays, facts.maxValidityDays)}
                  {facts.hasDailyPlans ? ` · ${t("dest.dailyNote")}` : ""}
                </dd>
              </div>
              <div>
                <dt>{t("includes.delivery")}</dt>
                <dd>{t("includes.deliveryValue")}</dd>
              </div>
              {lastSyncedAt ? (
                <div>
                  <dt>{t("dest.factUpdated")}</dt>
                  <dd>
                    <time dateTime={lastSyncedAt.toISOString()}>
                      {lastSyncedAt.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}
                    </time>
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
          <div className="card form">
            <TrustStrip />
            {guide ? (
              <EditorialGuideCard
                article={guide}
                href={href}
                eyebrow={t("blog.guideEyebrow")}
                linkLabel={t("blog.readGuide")}
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {covering.length ? (
        <section className="section" aria-labelledby="destination-regional">
          <div className="section-heading">
            <div>
              <h2 id="destination-regional">{t("dest.regionalTitle", { country })}</h2>
              <p className="muted">{t("dest.regionalBody")}</p>
            </div>
          </div>
          <ul className="pill-row">
            {covering.slice(0, 12).map((group) => (
              <li key={group.destinationSlug}>
                <Link className="badge badge-neutral" href={href(`/destinations/${group.destinationSlug}`)}>
                  {localizedCountryName("", locale, group.destinationName)} ·{" "}
                  {t("dest.regionalLine", { count: group.planCount, price: prices.price(group.fromPriceMinor) })}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {faq.length ? (
        <section className="section" aria-labelledby="destination-faq">
          <h2 id="destination-faq">{t("dest.faqTitle", { country })}</h2>
          <div className="stack">
            {faq.map((item) => (
              <details key={item.q} className="card dest-faq">
                <summary>
                  <h3>{item.q}</h3>
                </summary>
                <p>
                  {item.a}
                  {item.device ? (
                    <>
                      {" "}
                      <Link href={href("/compatibility")}>{t("footer.deviceCompatibility")}</Link>
                    </>
                  ) : null}
                </p>
              </details>
            ))}
          </div>
        </section>
      ) : null}

      {otherDestinations.length ? (
        <section className="section" aria-labelledby="region-more">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{t("catalog.keepExploring")}</p>
              <h2 id="region-more">{t("catalog.moreIn", { region: regionName })}</h2>
            </div>
          </div>
          <div className="grid grid-4">
            {otherDestinations.slice(0, 4).map((destination) => (
              <DestinationCard key={destination.id} destination={destination} />
            ))}
          </div>
        </section>
      ) : null}

      {facts ? (
        <div className="sticky-buy" role="region" aria-label={t("catalog.purchasePlan")}>
          <span className="sticky-buy-price" dir="ltr">
            {t("sticky.from", { price: prices.price(facts.fromPriceMinor, currency) })}
          </span>
          <a className="button" href="#plans">
            {t("sticky.seePlans")}
          </a>
        </div>
      ) : null}
    </>
  );
}
