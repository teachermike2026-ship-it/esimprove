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
} from "@/lib/catalog";
import { destinationFacts, type PlanPick } from "@/lib/destination-facts";
import { PlanCard } from "@/components/plan-card";
import { DestinationCard } from "@/components/destination-card";
import { DestinationFlag } from "@/components/country-flag";
import { EditorialGuideCard } from "@/components/blog/editorial-guide-card";
import { editorialForDestination } from "@/lib/editorial";
import { travelGuideForDestination } from "@/lib/travel-guides";
import { formatData, formatMoney } from "@/lib/money";
import { bingDestinationMeta } from "@/lib/bing-index";
import { siteUrl } from "@/lib/config";
import { absoluteLocalizedUrl, localizedCountryName } from "@/lib/i18n/config";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { getI18n } from "@/lib/i18n/server";
import { AppPart, WebsiteFactsOnly } from "@/components/app-part";
import { AppText } from "@/components/app-text";
import { AppUnlistedRedirect, PlayCount } from "@/components/app-play-list";
import { AppUnlistedRedirectScript } from "@/components/app-play-redirect-script";
import { countAppPlans, isPlanSoldInApp } from "@/lib/play-billing/app-listing";
import { androidPurchaseMode } from "@/lib/android-app";
import { fitDescription, fitTitle, topCountryHeading, topCountrySeo } from "@/lib/destination-seo";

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
  const facts = destinationFacts(await getPlansForDestination(db, row.destination.id));
  const country = localizedCountryName(row.destination.countryCode, locale, row.destination.name);
  const values = facts && {
    count: facts.planCount,
    price: formatMoney(facts.fromPriceMinor, facts.currency),
    minData: formatData(facts.minDataMb, t("common.unlimited")),
    maxData: formatData(facts.maxDataMb, t("common.unlimited")),
    minDays: facts.minValidityDays,
    maxDays: facts.maxValidityDays,
  };
  const top = values && topCountrySeo(slug, locale, values);
  const { title, absolute } = fitTitle(
    values
      ? [
          ...(top ? [top.title] : []),
          t("dest.seoTitle", { country, price: values.price }),
          t("dest.seoTitleShort", { country, price: values.price }),
        ]
      : [t("catalog.destinationTitle", { country })],
    " | Esimprove",
  );
  const metadata = await localizedMetadata({
    path: `/destinations/${row.destination.slug}`,
    title,
    absoluteTitle: absolute,
    description: values
      ? fitDescription(top?.description ?? t("dest.metaDescription", { country, ...values }))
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
  return { ...metadata, ...bingDestinationMeta(row.destination.slug, facts?.planCount ?? 0) };
}

export default async function DestinationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { t, href, locale } = await getI18n();
  const db = await getDb();
  const row = await getDestinationBySlug(db, slug);
  if (!row) notFound();
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  const [plans, regionDestinations, lastSyncedAt] = await Promise.all([
    getPlansForDestination(db, row.destination.id),
    getDestinationsForRegion(db, row.region.slug),
    getCatalogSyncTimestamp(db),
  ]);
  const otherDestinations = regionDestinations.filter((item) => item.id !== row.destination.id);
  // Android app (play_billing): only plans in the Google Play list are shown and counted.
  const appPlanCount = countAppPlans(plans);
  // Facts and picks from the app's plans only (shown in the app instead of the website's).
  const appFacts = destinationFacts(plans.filter((plan) => isPlanSoldInApp(plan.slug)));
  const appOtherDestinations = otherDestinations.filter((item) => (item.appPlanCount ?? item.planCount) > 0);
  const fromPrice = plans.length > 0 ? Math.min(...plans.map((plan) => plan.priceMinor)) : null;
  const facts = destinationFacts(plans);
  const covering = await getMultiCountryPlansCovering(db, row.destination.countryCode, row.destination.id);
  const country = localizedCountryName(row.destination.countryCode, locale, row.destination.name);
  const regionName = t(`region.${row.region.slug}`);
  const destinationDescription =
    locale === "en"
      ? row.destination.description
      : t("catalog.destinationDescription", { country });
  const guide = editorialForDestination(row.destination.slug) ?? travelGuideForDestination(row.destination.slug);
  const money = (minor: number) => formatMoney(minor, facts?.currency ?? "USD");
  const dayCount = (count: number) => (count === 1 ? t("dest.oneDay") : t("dest.daysSingle", { days: count }));
  const days = (min: number, max: number) => (min === max ? dayCount(min) : t("dest.daysRange", { min, max }));
  const planLabel = (plan: PlanPick) => `${formatData(plan.dataMb, t("common.unlimited"))} · ${dayCount(plan.validityDays)}`;

  // Answers are generated only from catalog facts shown on this page.
  // `appA`: neutral variant shown inside the Android app instead of `a` (the JSON-LD keeps `a`).
  // `price`: the answer states prices, so the app hides the whole item (data-app-price).
  const faq: Array<{ q: string; a: string; appA?: string; device?: boolean; price?: boolean }> = [];
  if (facts) {
    faq.push({
      q: t("dest.faqPriceQ", { country }),
      a: t("dest.faqPriceA", {
        country,
        count: facts.planCount,
        price: money(facts.fromPriceMinor),
        cheapest: planLabel(facts.cheapest),
      }),
      appA: t("appText.dest.faqPriceA", {
        country,
        count: facts.planCount,
        price: money(facts.fromPriceMinor),
        cheapest: planLabel(facts.cheapest),
      }),
      price: true,
    });
    if (facts.forAWeek && facts.forAMonth && facts.bestValuePerGb) {
      const withPrice = (plan: PlanPick) => `${planLabel(plan)} (${money(plan.priceMinor)})`;
      faq.push({
        q: t("dest.faqBestQ", { country }),
        a: t("dest.faqBestA", {
          country,
          week: withPrice(facts.forAWeek),
          month: withPrice(facts.forAMonth),
          value: `${money(facts.bestValuePerGb.centsPerGb)} (${planLabel(facts.bestValuePerGb)})`,
        }),
        price: true,
      });
    }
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
      a: facts.allDataOnly ? t("dest.faqPhoneAAll") : t("dest.faqPhoneASome"),
    });
    const inChina =
      row.destination.countryCode === "CN" || plans.some((plan) => plan.coverage?.includes("CN"));
    faq.push({
      q: t("dest.faqWhatsappQ", { country }),
      a: inChina ? `${t("dest.faqWhatsappA")} ${t("dest.faqWhatsappChina")}` : t("dest.faqWhatsappA"),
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
      appA: facts.activationWindowDays
        ? `${validity} ${t("appText.dest.faqActivationWindow", { days: facts.activationWindowDays })}`
        : undefined,
    });
    faq.push({ q: t("dest.faqDeliveryQ", { country }), a: t("dest.faqDeliveryA"), appA: t("appPlayOnly.dest.faqDeliveryA") });
    faq.push({ q: t("dest.faqDeviceQ", { country }), a: t("dest.faqDeviceA"), appA: t("appText.dest.faqDeviceA"), device: true });
  }
  const picksFor = (from: typeof facts): Array<[string, PlanPick, string | null]> => {
    const pickCandidates: Array<[string, PlanPick | null, string | null]> = from
      ? [
          [t("dest.pickCheapest"), from.cheapest, null],
          [
            t("dest.pickValue"),
            from.bestValuePerGb,
            from.bestValuePerGb ? t("dest.perGb", { price: money(from.bestValuePerGb.centsPerGb) }) : null,
          ],
          [t("dest.pickWeek"), from.forAWeek, null],
          [t("dest.pickMonth"), from.forAMonth, null],
          [t("dest.pickMostData"), from.mostData, null],
        ]
      : [];
    const seenPicks = new Set<string>();
    const list: Array<[string, PlanPick, string | null]> = [];
    for (const [label, plan, extra] of pickCandidates) {
      if (!plan || seenPicks.has(plan.slug)) continue;
      seenPicks.add(plan.slug);
      list.push([label, plan, extra]);
    }
    return list;
  };
  const picks = picksFor(facts);
  const appPicks = picksFor(appFacts);
  const dataRange = (from: NonNullable<typeof facts>) => (
    <>
      <span dir="ltr">
        {formatData(from.minDataMb, t("common.unlimited"))} – {formatData(from.maxDataMb, t("common.unlimited"))}
      </span>
      {from.hasDailyPlans ? ` · ${t("dest.dailyNote")}` : ""}
    </>
  );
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
    <WebsiteFactsOnly>
      {/* Android app: leave a destination without plans in the Google Play list before it paints. */}
      {appPlanCount === 0 && androidPurchaseMode() === "play_billing" ? (
        <AppUnlistedRedirectScript target={href("/")} nonce={nonce} />
      ) : null}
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
                        // Google leaves out products without a picture: each plan has its own.
                        image: `${siteUrl}/og/plan/${plan.slug}`,
                        description: t("plan.metaDescription", {
                          country: plan.destinationName,
                          data: formatData(plan.dataMb, t("common.unlimited")),
                          days: plan.validityDays,
                          price: formatMoney(plan.priceMinor, plan.currency),
                          networks: plan.networkSummary || "—",
                        }),
                        sku: plan.slug,
                        brand: { "@type": "Brand", name: "ESIMPROVE" },
                        url: absoluteLocalizedUrl(`/plans/${plan.slug}`, locale, siteUrl),
                        offers: {
                          "@type": "Offer",
                          url: absoluteLocalizedUrl(`/plans/${plan.slug}`, locale, siteUrl),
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
            coverage={[...new Set(plans.flatMap((plan) => plan.coverage ?? []))]}
            max={6}
            size="lg"
            eager
          />
        </div>
        <div className="destination-hero-copy">
          <p className="eyebrow">{regionName}</p>
          <h1>{topCountryHeading(row.destination.slug, locale) ?? t("catalog.destinationTitle", { country })}</h1>
          <div className="pill-row">
            <span className="badge badge-neutral">
              <PlayCount
                web={t("catalog.plansBadge", { count: plans.length })}
                app={t("catalog.plansBadge", { count: appPlanCount })}
              />
            </span>
            {fromPrice !== null ? (
              <span className="badge badge-neutral" dir="ltr" data-app-price="">
                {t("catalog.fromPrice", { price: formatMoney(fromPrice, "USD") })}
              </span>
            ) : null}
          </div>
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

      <section className="section" aria-labelledby="destination-plans">
        <div className="section-heading">
          <div>
            <h2 id="destination-plans">
              {t("catalog.plansFor", { country: row.destination.name })}
            </h2>
          </div>
          <Link
            className="button button-ghost"
            href={href(`/plans?destination=${row.destination.slug}`)}
          >
            {t("catalog.filterAllPlans")}
          </Link>
        </div>
        <div className="grid grid-3">
          {plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} />
          ))}
        </div>
        {/* Explanations stay below the plans, so the plans are seen first. */}
        <div className="dest-plans-note">
          <p className="lead" data-app-trim="">{destinationDescription}</p>
          <p className="muted" data-app-trim="">{t("catalog.compareBody")}</p>
        </div>
      </section>

      {covering.length ? (
        <section
          className="section"
          aria-labelledby="destination-regional"
          data-play-unlisted={covering.slice(0, 12).some((group) => (group.appPlanCount ?? group.planCount) > 0) ? undefined : ""}
        >
          <div className="section-heading">
            <div>
              <h2 id="destination-regional">{t("dest.regionalTitle", { country })}</h2>
              <p className="muted" data-app-trim="">{t("dest.regionalBody")}</p>
            </div>
          </div>
          <ul className="pill-row" data-play-web="">
            {covering.slice(0, 12).map((group) => (
              <li key={group.destinationSlug}>
                <Link className="badge badge-neutral" href={href(`/destinations/${group.destinationSlug}`)}>
                  {group.destinationName} ·{" "}
                  <AppText
                    web={t("dest.regionalLine", { count: group.planCount, price: money(group.fromPriceMinor) })}
                    app={t("appCatalogue.dest.regionalLine", { count: group.planCount })}
                  />
                </Link>
              </li>
            ))}
          </ul>
          {/* Android app (play_billing): bundles with plans in the Google Play list, counting only those. */}
          <ul className="pill-row" data-play-only="flex" hidden data-dest-regional-app="">
            <AppPart>
            {covering
              .slice(0, 12)
              .filter((group) => (group.appPlanCount ?? group.planCount) > 0)
              .map((group) => (
                <li key={group.destinationSlug}>
                  <Link className="badge badge-neutral" href={href(`/destinations/${group.destinationSlug}`)}>
                    {group.destinationName} · {t("appCatalogue.dest.regionalLine", { count: group.appPlanCount ?? group.planCount })}
                  </Link>
                </li>
              ))}
            </AppPart>
          </ul>
        </section>
      ) : null}

      <section className="section dest-install" aria-labelledby="destination-install" data-dest-install="">
        <h2 id="destination-install">{t("dest.installTitle", { country })}</h2>
        <p className="lead" data-app-trim="">{t("dest.installLead")}</p>
        <div className="grid grid-2">
          <div className="card form">
            <h3>{t("dest.installIphoneTitle")}</h3>
            <ol>
              <li>{t("dest.installIphone1")}</li>
              <li>{t("dest.installIphone2")}</li>
              <li>{t("dest.installIphone3")}</li>
            </ol>
          </div>
          <div className="card form">
            <h3>{t("dest.installAndroidTitle")}</h3>
            <ol>
              <li>{t("dest.installAndroid1")}</li>
              <li>{t("dest.installAndroid2")}</li>
              <li>{t("dest.installAndroid3")}</li>
            </ol>
          </div>
        </div>
        <p>{t("dest.installArrive", { country })}</p>
        <p className="muted">
          {t("dest.installGuides")} <Link href={href("/guides/install-ios")}>{t("dest.installGuideIos")}</Link>
          {" · "}
          <Link href={href("/guides/install-android")}>{t("dest.installGuideAndroid")}</Link>
        </p>
      </section>

      {faq.length ? (
        <section className="section" aria-labelledby="destination-faq" data-app-trim="">
          <h2 id="destination-faq">{t("dest.faqTitle", { country })}</h2>
          <div className="stack">
            {faq.map((item) => (
              <details key={item.q} className="card dest-faq" data-app-price={item.price ? "" : undefined}>
                <summary>
                  <h3>{item.q}</h3>
                </summary>
                <p>
                  {item.appA ? <AppText web={item.a} app={item.appA} /> : item.a}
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

      <section className="section" aria-labelledby="region-more" data-play-unlisted={appOtherDestinations.length ? undefined : ""}>
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t("catalog.keepExploring")}</p>
            <h2 id="region-more">{t("catalog.moreIn", { region: regionName })}</h2>
          </div>
        </div>
        <div className="grid grid-4" data-play-web="">
          {otherDestinations.slice(0, 4).map((destination) => (
            <DestinationCard key={destination.id} destination={destination} />
          ))}
        </div>
        {/* Android app: four destinations that have plans in the app. */}
        <div className="grid grid-4" data-play-only="grid" hidden>
          <AppPart>
            {appOtherDestinations.slice(0, 4).map((destination) => (
              <DestinationCard key={destination.id} destination={destination} />
            ))}
          </AppPart>
        </div>
      </section>
      {/* Last on the website, plans come first. The app keeps it under the title (android-app-ui.css). */}
      {facts ? (
        <section className="section dest-facts" aria-labelledby="destination-facts">
          <div className="card form">
            <h2 id="destination-facts">{t("dest.factsTitle", { country })}</h2>
            <dl className="meta-list">
              <div data-app-price="">
                <dt>{t("dest.factPrice")}</dt>
                <dd>
                  {t("dest.factPriceValue", {
                    from: money(facts.fromPriceMinor),
                    to: money(facts.toPriceMinor),
                    count: facts.planCount,
                  })}
                </dd>
              </div>
              <div>
                <dt>{t("dest.factData")}</dt>
                <dd>
                  {appFacts ? <PlayCount web={dataRange(facts)} app={dataRange(appFacts)} /> : dataRange(facts)}
                </dd>
              </div>
              <div>
                <dt>{t("dest.factValidity")}</dt>
                <dd>
                  {appFacts ? (
                    <PlayCount
                      web={days(facts.minValidityDays, facts.maxValidityDays)}
                      app={days(appFacts.minValidityDays, appFacts.maxValidityDays)}
                    />
                  ) : (
                    days(facts.minValidityDays, facts.maxValidityDays)
                  )}
                </dd>
              </div>
              <div>
                <dt>{t("dest.factNetworks")}</dt>
                <dd>{facts.networks.length ? facts.networks.join(", ") : t("dest.networksOnPlan")}</dd>
              </div>
              <div>
                <dt>{t("dest.fact5G")}</dt>
                <dd>{facts.has5G ? t("dest.fiveGYes") : t("dest.fiveGNo")}</dd>
              </div>
              <div>
                <dt>{t("dest.factPhone")}</dt>
                <dd>{facts.allDataOnly ? t("dest.dataOnlyAll") : t("dest.dataOnlySome")}</dd>
              </div>
              <div>
                <dt>{t("dest.factDelivery")}</dt>
                <dd>{t("dest.deliveryValue")}</dd>
              </div>
              {lastSyncedAt ? (
                <div>
                  <dt>{t("dest.factUpdated")}</dt>
                  <dd>
                    <time dateTime={lastSyncedAt.toISOString()}>
                      {lastSyncedAt.toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" })}
                    </time>
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
          {[
            { list: picks, marks: { "data-play-web": "" } },
            // Android app: picks among the app's plans only.
            { list: appPicks, marks: { "data-play-only": "block", hidden: true } },
          ].map(({ list, marks }, index) => {
            if (!list.length) return null;
            const content = (
              <>
              <h2>{t("dest.picksTitle", { country })}</h2>
              <ul className="dest-picks">
                {list.map(([label, plan, extra]) => (
                  <li key={label}>
                    <span className="muted">{label}:</span>{" "}
                    <Link href={href(`/plans/${plan.slug}`)}>
                      {planLabel(plan)}
                      <span data-app-price="">
                        {" "}
                        — <span dir="ltr">{money(plan.priceMinor)}</span>
                      </span>
                    </Link>
                    {extra ? (
                      <span className="muted" data-app-price="">
                        {" "}
                        ({extra})
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
              </>
            );
            return (
              <div key={index} className="card form" data-app-trim="" {...marks}>
                {list === appPicks ? <AppPart>{content}</AppPart> : content}
              </div>
            );
          })}
          {facts.priceBySize.length ? (
            <div className="card form" data-app-price="" data-dest-sizes="">
              <h2 id="destination-sizes">{t("dest.sizesTitle", { country })}</h2>
              <div className="table-wrap">
                <table className="data-table" aria-labelledby="destination-sizes">
                  <thead>
                    <tr>
                      <th scope="col">{t("dest.sizesData")}</th>
                      <th scope="col">{t("dest.sizesValidity")}</th>
                      <th scope="col">{t("dest.sizesPrice")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facts.priceBySize.map((plan) => (
                      <tr key={plan.slug}>
                        <th scope="row">
                          <Link href={href(`/plans/${plan.slug}`)}>
                            <span dir="ltr">{formatData(plan.dataMb, t("common.unlimited"))}</span>
                          </Link>
                        </th>
                        <td>{dayCount(plan.validityDays)}</td>
                        <td dir="ltr">{money(plan.priceMinor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted" data-app-trim="">{t("dest.sizesNote")}</p>
            </div>
          ) : null}
        </section>
      ) : null}
      {/* Android app: a destination without plans in the app is not shown there. */}
      {appPlanCount === 0 && androidPurchaseMode() === "play_billing" ? <AppUnlistedRedirect target={href("/")} /> : null}
    </WebsiteFactsOnly>
  );
}
