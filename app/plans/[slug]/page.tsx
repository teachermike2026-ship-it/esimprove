import type { Metadata } from "next";
import Link from "next/link";
import { DestinationFlag } from "@/components/country-flag";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { getPlanBySlug, getPlansForDestination } from "@/lib/catalog";
import { checkFulfillmentReadiness } from "@/lib/fulfillment-readiness";
import { addToCartAction } from "@/app/actions/cart";
import { formatData, formatMoney, isUnlimitedData } from "@/lib/money";
import { siteUrl } from "@/lib/config";
import { EditorialGuideCard } from "@/components/blog/editorial-guide-card";
import { editorialForDestination, editorialForRegion } from "@/lib/editorial";
import { travelGuideForDestination } from "@/lib/travel-guides";
import { absoluteLocalizedUrl, localizedCountryName } from "@/lib/i18n/config";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { getI18n } from "@/lib/i18n/server";
import {
  demoPlan,
  demoProductEnabled,
  isDemoProductSlug,
} from "@/lib/demo-plan";
import {
  AlertIcon,
  ArrowRight,
  CartIcon,
  CheckIcon,
  ClockIcon,
  GlobeIcon,
  QrIcon,
  ShieldIcon,
  SignalIcon,
} from "@/components/icons";
import { AppText } from "@/components/app-text";
import { appDataLabel, appPlanKind, appPlanLine } from "@/lib/app-plan-line";
import { PlayBillingBuy, PlayBillingNotInApp } from "@/components/play-billing-buy";
import { AppUnlistedRedirect } from "@/components/app-play-list";
import { AppUnlistedRedirectScript } from "@/components/app-play-redirect-script";
import { appRedirectForUnlistedPlan, countAppPlans, isPlanSoldInApp } from "@/lib/play-billing/app-listing";
import { PlanBuyLabel } from "@/components/plan-buy-label";
import { androidPurchaseMode } from "@/lib/android-app";
import { isInPlayCatalogue } from "@/lib/play-billing/play-catalogue";
import { playProductIdForSlug } from "@/lib/play-billing/products";
import { isDailyPlan, planDataLabel } from "@/lib/plan-traits";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { t } = await getI18n();
  if (demoProductEnabled() && isDemoProductSlug(slug)) {
    return localizedMetadata({
      path: `/plans/${demoPlan.slug}`,
      title: t("demo.metaTitle"),
      description: t("demo.metaDescription"),
      robots: { index: false, follow: false },
    });
  }
  const db = await getDb();
  const plan = await getPlanBySlug(db, slug);
  if (!plan || plan.status !== "published") notFound();
  const ogImageUrl = `${siteUrl}/og/plan/${plan.slug}`;
  return localizedMetadata({
    path: `/plans/${plan.slug}`,
    // Supplier plan names already start with the country ("Spain 3GB 30Days").
    title: plan.name.toLowerCase().startsWith(plan.destinationName.toLowerCase())
      ? t("plan.seoTitle", { plan: plan.name, price: formatMoney(plan.priceMinor, plan.currency) })
      : t("catalog.planMetaTitle", { country: plan.destinationName, plan: plan.name }),
    description: t("plan.metaDescription", {
      country: plan.destinationName,
      data: formatData(plan.dataMb, t("common.unlimited")),
      days: plan.validityDays,
      price: formatMoney(plan.priceMinor, plan.currency),
      networks: plan.networkSummary || "—",
    }),
    // Plan pages are kept out of Google's index to protect crawl budget for
    // the 245 destination pages that actually rank. They stay follow:true so
    // link equity from destination pages flows through.
    robots: { index: false, follow: true },
    openGraph: {
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${plan.destinationName} eSIM plan`,
        },
      ],
    },
  });
}

export default async function PlanPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t, href, locale } = await getI18n();
  const demo = demoProductEnabled() && isDemoProductSlug(slug);
  const plan = demo ? demoPlan : await getPlanBySlug(await getDb(), slug);
  if (!plan || plan.status !== "published") notFound();
  const countryName = localizedCountryName(plan.countryCode, locale, plan.destinationName);
  const dataLabel = planDataLabel(t, plan, isUnlimitedData(plan.dataMb) ? t("common.unlimited") : formatData(plan.dataMb));
  const daysLabel = plan.validityDays === 1 ? t("dest.oneDay") : `${plan.validityDays} ${t("common.days")}`;
  // Android app only: the plan in plain words, e.g. "1000 MB of internet in Morocco for 7 days".
  const appPlanSentence = appPlanLine(t, {
    data: appDataLabel(plan.dataMb),
    country: countryName,
    days: plan.validityDays,
    kind: appPlanKind({ unlimited: isUnlimitedData(plan.dataMb), features: plan.features }),
  });
  const planRegionName = t(`region.${plan.regionSlug}`);
  const nonce = demo ? undefined : ((await headers()).get("x-nonce") ?? undefined);
  const related = demo
    ? []
    : (await getPlansForDestination(await getDb(), plan.destinationId)).filter(
        (item) => item.id !== plan.id,
      );
  const knownFeatureKeys: Record<string, string> = {
    "Data-only plan": t("catalog.featureDataOnly"),
    "QR or manual activation": t("catalog.featureQr"),
    "Install before travel": t("catalog.featureInstall"),
  };
  // `app`: neutral variant shown inside the Android app (the supplier writes
  // "Activate within N days of purchase"; the app says "of the order date").
  const activateWithinApp = (feature: string) => {
    const match = /^Activate within (\d+) days of purchase$/.exec(feature);
    return match ? t("appText.catalog.activateWithin", { days: Number(match[1]) }) : null;
  };
  const features: Array<{ web: string; app: string | null }> = demo
    ? [t("demo.featureLocal"), t("demo.featureNoSupplier"), t("demo.featureNoPayment")].map((web) => ({ web, app: null }))
    : [
        ...plan.features.map((f) => ({ web: knownFeatureKeys[f] ?? f, app: activateWithinApp(f) })),
        { web: t("catalog.installIncluded"), app: t("appText.catalog.installIncluded") },
      ];

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: t("nav.plans"),
        item: absoluteLocalizedUrl("/plans", locale, siteUrl),
      },
      {
        "@type": "ListItem",
        position: 2,
        name: plan.destinationName,
        item: absoluteLocalizedUrl(`/destinations/${plan.destinationSlug}`, locale, siteUrl),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: plan.name,
        item: absoluteLocalizedUrl(`/plans/${plan.slug}`, locale, siteUrl),
      },
    ],
  };

  // Plan FAQs built from verifiable plan data only — no fabricated claims.
  // `appQuestion` / `appAnswer`: neutral variants shown inside the Android app (the JSON-LD keeps the originals).
  const planFaqs: Array<{ question: string; answer: string; appQuestion?: string; appAnswer?: string }> = [];
  if (!demo) {
    // Data FAQ
    const unlimitedFeature = plan.features.find((f) => f.startsWith("Unlimited data"));
    const unlimitedDailyFeature = plan.features.find((f) => f.startsWith("Unlimited daily"));
    const dailyFupFeature = plan.features.find((f) => f.includes("per day, then reduced speed"));
    const dailyPauseFeature = plan.features.find((f) => f.includes("per day, then service pauses"));
    const speedFeature = plan.features.find((f) => f.startsWith("Network:"));
    let dataAnswer: string;
    if (unlimitedFeature) {
      dataAnswer =
        "This plan provides unlimited data, subject to fair-use terms. Speed limits may apply — check the plan name for details.";
    } else if (unlimitedDailyFeature) {
      dataAnswer = "This plan provides unlimited daily data.";
    } else if (dailyFupFeature) {
      dataAnswer = `This plan provides ${formatData(plan.dataMb)} per day. After reaching the daily limit, data continues at a reduced speed.`;
    } else if (dailyPauseFeature) {
      dataAnswer = `This plan provides ${formatData(plan.dataMb)} per day. After the daily limit is reached, data pauses until midnight.`;
    } else {
      dataAnswer = `This plan includes ${formatData(plan.dataMb)} of data.`;
    }
    if (speedFeature) dataAnswer += ` ${speedFeature.replace("Network:", "Network speed:").trim()}.`;
    planFaqs.push({ question: t("plan.faqDataQ"), answer: dataAnswer });

    // Validity FAQ
    const activationStartFeature = plan.features.find((f) => f.startsWith("Validity starts"));
    const activationWindowFeature = plan.features.find((f) => f.startsWith("Activate within"));
    let validityAnswer = `This plan is valid for ${plan.validityDays} ${plan.validityDays === 1 ? "day" : "days"}`;
    if (activationStartFeature) validityAnswer += `. ${activationStartFeature}.`;
    else validityAnswer += ".";
    const validityBase = validityAnswer;
    if (activationWindowFeature) validityAnswer += ` ${activationWindowFeature}.`;
    planFaqs.push({
      question: t("plan.faqValidityQ"),
      answer: validityAnswer,
      appAnswer:
        activationWindowFeature && /days of purchase/.test(activationWindowFeature)
          ? `${validityBase} ${activationWindowFeature.replace("days of purchase", "days of the order date")}.`
          : undefined,
    });

    // Coverage FAQ
    if (plan.coverageSummary) {
      planFaqs.push({
        question: t("plan.faqCoverageQ"),
        answer: `This plan covers ${plan.coverageSummary}. Coverage depends on the local network operators available in that area.`,
      });
    }

    // Activation FAQ
    planFaqs.push({
      question: t("plan.faqActivationQ"),
      answer: t("plan.faqActivationA"),
      appQuestion: t("appText.plan.faqActivationQ"),
      appAnswer: t("appText.plan.faqActivationA"),
    });
  }

  // Offer availability mirrors checkout: "InStock" only when the supplier can
  // fulfil the order right now (live ordering on and enough supplier balance).
  // Google Play purchase inside the Android app (ANDROID_APP_PURCHASE_MODE=play_billing).
  // Only plans in the Play catalogue (lib/play-billing/play-catalogue.json) have a Play product;
  // the others show a neutral note in the app instead of a buy button.
  const playMode = !demo && androidPurchaseMode() === "play_billing";
  const playId = !demo && androidPurchaseMode() === "play_billing" ? playProductIdForSlug(plan.slug) : null;
  const playProductId = playId && isInPlayCatalogue(playId) ? playId : null;
  const playNotInApp = playMode && !playProductId;
  // Android app: a plan outside the Google Play list is not shown; the app goes to
  // the destination instead (or home when the destination has no plans in the app).
  const appRedirect = playNotInApp
    ? href(appRedirectForUnlistedPlan(plan.destinationSlug, countAppPlans(related)))
    : null;
  const relatedInApp = countAppPlans(related);

  const purchasable = demo
    ? false
    : (
        await checkFulfillmentReadiness(await getDb(), [
          { supplierKey: plan.supplierKey, unitCostMinor: plan.costMinor, quantity: 1 },
        ])
      ).ok;
  // Pass readers (and link equity) from the plan to its in-depth travel guide.
  const guide =
    editorialForDestination(plan.destinationSlug) ??
    travelGuideForDestination(plan.destinationSlug) ??
    editorialForRegion(plan.regionSlug);
  const planUrl = absoluteLocalizedUrl(`/plans/${plan.slug}`, locale, siteUrl);
  const ogImageUrl = `${siteUrl}/og/plan/${plan.slug}`;
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${planUrl}#product`,
    name: `${plan.destinationName} eSIM — ${formatData(plan.dataMb)}, ${plan.validityDays} days`,
    image: ogImageUrl,
    description: t("plan.metaDescription", {
      country: plan.destinationName,
      data: formatData(plan.dataMb),
      days: plan.validityDays,
      price: formatMoney(plan.priceMinor, plan.currency),
      networks: plan.networkSummary || "—",
    }),
    sku: plan.slug,
    category: "Prepaid travel eSIM data plan",
    brand: { "@type": "Brand", name: "ESIMPROVE" },
    url: planUrl,
    additionalProperty: [
      { "@type": "PropertyValue", name: "Data allowance", value: formatData(plan.dataMb) },
      { "@type": "PropertyValue", name: "Validity", value: `${plan.validityDays} days` },
      { "@type": "PropertyValue", name: "Coverage", value: plan.coverageSummary },
      ...(plan.networkSummary ? [{ "@type": "PropertyValue", name: "Networks", value: plan.networkSummary }] : []),
    ],
    offers: {
      "@type": "Offer",
      url: planUrl,
      price: (plan.priceMinor / 100).toFixed(2),
      priceCurrency: plan.currency,
      availability: purchasable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      seller: { "@type": "Organization", name: "ESIMPROVE", url: siteUrl },
    },
  };

  const faqJsonLd =
    planFaqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: planFaqs.map(({ question, answer }) => ({
            "@type": "Question",
            name: question,
            acceptedAnswer: { "@type": "Answer", text: answer },
          })),
        }
      : null;

  return (
    <>
      {/* Android app: leave a plan outside the Google Play list before it paints. */}
      {appRedirect ? <AppUnlistedRedirectScript target={appRedirect} nonce={nonce} /> : null}
      {!demo ? (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
        />
      ) : null}
      {!demo ? (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
        />
      ) : null}
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      ) : null}
      <nav aria-label="Breadcrumb">
        <ol className="breadcrumbs">
          <li>
            <Link href={href("/plans")}>{t("nav.plans")}</Link>
          </li>
          <li>
            <Link
              href={href(
                demo
                  ? `/plans?region=${plan.regionSlug}`
                  : `/destinations/${plan.destinationSlug}`,
              )}
            >
              {countryName}
            </Link>
          </li>
          <li aria-current="page">
            {demo ? plan.name : `\u2068${dataLabel}\u2069 · ${daysLabel}`}
          </li>
        </ol>
      </nav>

      {/* Buy box first on phones, texts after it (globals.css, .plan-split). */}
      <div className="split plan-split">
        <section className={`card plan-detail accent-${plan.accent}`}>
          {demo ? (
            <p>
              <span className="badge badge-demo">{t("demo.badge")}</span>
            </p>
          ) : null}
          <p className="eyebrow plan-card-place">
            <DestinationFlag countryCode={plan.countryCode} name={countryName} coverage={plan.coverage} />
            <span>
              {countryName} · {planRegionName}
            </span>
          </p>
          <div className="plan-detail-head">
            <div>
              <h1>
                <span data-web-only="">{demo ? plan.name : `\u2068${dataLabel}\u2069 · ${daysLabel}`}</span>
                <span data-app-only="inline" hidden>
                  {appPlanSentence}
                </span>
              </h1>
              <p className="lead" data-web-only="">
                {demo ? t("demo.shortDescription") : t("catalog.planDescription", { country: countryName })}
              </p>
            </div>
          </div>
          {/* Hidden in the Android app: the plain sentence above already says data, country and days. */}
          <div className="plan-detail-stats" data-web-only="">
            <div>
              <strong dir={isDailyPlan(plan) ? undefined : "ltr"}>{dataLabel}</strong>
              <span>{t("catalog.data")}</span>
            </div>
            <div>
              <strong>{daysLabel}</strong>
              <span>{t("catalog.validity")}</span>
            </div>
            <div>
              <strong>{demo ? t("demo.coverageValue") : plan.coverageSummary}</strong>
              <span>{t("catalog.coverageLabel")}</span>
            </div>
          </div>
          {/*
            Android app (play_billing) only: the Google Play price and buy button, or the
            "not available in the app yet" note, right under the Data / Validity / Coverage
            cards. Rendered once; both components render nothing in a normal browser.
          */}
          {playProductId ? <PlayBillingBuy productId={playProductId} /> : null}
          {playNotInApp ? <PlayBillingNotInApp /> : null}
          {demo ? (
            <div className="callout callout-warning">
              <AlertIcon className="inline-icon" />
              <p>{t("demo.detailDescription")}</p>
            </div>
          ) : null}
        </section>

        <aside className="checkout-sidebar" aria-label={t("catalog.purchasePlan")}>
          <section className="card summary-card">
            {demo ? (
              <p>
                <span className="badge badge-demo">{t("demo.badge")}</span>
              </p>
            ) : null}
            <div className="price-block" style={{ marginTop: "0.7rem" }} data-app-price="">
              <span className="price" dir="ltr">
                {formatMoney(plan.priceMinor, plan.currency)}
              </span>
            </div>
            <div className="summary-row">
              <span>{t("catalog.data")}</span>
              <span dir={isDailyPlan(plan) ? undefined : "ltr"}>{dataLabel}</span>
            </div>
            <div className="summary-row">
              <span>{t("catalog.validity")}</span>
              <span>{daysLabel}</span>
            </div>
            <div className="summary-row">
              <span>{t("catalog.activation")}</span>
              <span>
                {demo ? t("demo.activationValue") : t("catalog.activationValue")}
              </span>
            </div>
            <div className="summary-row" data-app-purchase-ui="">
              <span>{t("catalog.payment")}</span>
              <span>{demo ? t("demo.paymentValue") : t("catalog.paymentValue")}</span>
            </div>
            <div className="summary-total" data-app-purchase-ui="">
              <span>{t("common.total")}</span>
              <span dir="ltr">{formatMoney(plan.priceMinor, plan.currency)}</span>
            </div>
            {demo ? (
              <div className="stack-sm" style={{ marginTop: "1rem" }}>
                <Link className="button button-wide" href={href("/checkout?demo=1")}>
                  <ArrowRight className="inline-icon" /> {t("demo.previewCheckout")}
                </Link>
                <p className="form-note">{t("demo.previewExplain")}</p>
              </div>
            ) : (
              <div className="stack-sm" style={{ marginTop: "1rem" }}>
                <form action={addToCartAction} data-analytics-cart-add>
                  <input type="hidden" name="planId" value={plan.id} />
                  <input type="hidden" name="quantity" value="1" />
                  <input type="hidden" name="checkout" value="1" />
                  <button className="button button-wide" type="submit">
                    <CartIcon className="inline-icon" /> {t("catalog.buyPlan")}
                  </button>
                </form>
                <form action={addToCartAction} data-analytics-cart-add>
                  <input type="hidden" name="planId" value={plan.id} />
                  <input type="hidden" name="quantity" value="1" />
                  <button className="button button-secondary button-wide" type="submit">
                    {t("catalog.addToCart")}
                  </button>
                </form>
              </div>
            )}
            <p className="form-note" data-app-purchase-ui="">
              <ClockIcon className="inline-icon" />{" "}
              {demo ? t("demo.priceNote") : t("catalog.chargeNote")}
            </p>
          </section>
          <section className="card summary-card">
            <h2>
              <GlobeIcon className="inline-icon" /> {t("catalog.needDestination")}
            </h2>
            <p className="muted small" data-app-trim="">{t("catalog.needDestinationBody")}</p>
            <Link className="button button-ghost button-small" href={href("/plans")}>
              {t("catalog.allPlans")} <ArrowRight className="inline-icon" />
            </Link>
          </section>
        </aside>

        <div className="stack plan-texts">
          {!demo ? (
            <div className="callout" data-app-trim="">
              <ShieldIcon className="inline-icon" />
              <p>
                <AppText web={t("catalog.coverageNote")} app={t("appText.catalog.coverageNote")} />
              </p>
            </div>
          ) : null}

          <section className="card form" aria-labelledby="plan-included">
            <h2 id="plan-included">{t("catalog.includesTitle")}</h2>
            <ul className="check-list">
              {features.map((feature) => (
                <li key={feature.web}>
                  <CheckIcon className="inline-icon" />{" "}
                  {feature.app ? <AppText web={feature.web} app={feature.app} /> : feature.web}
                </li>
              ))}
            </ul>
          </section>

          <section className="card form" aria-labelledby="plan-before">
            <h2 id="plan-before">{t("catalog.beforeInstall")}</h2>
            <div className="grid grid-2">
              <div className="stack-sm">
                <h3>
                  <SignalIcon className="inline-icon" /> {t("catalog.checkDevice")}
                </h3>
                <p className="muted small" data-app-trim="">{t("catalog.checkDeviceBody")}</p>
                <Link
                  className="button button-ghost button-small"
                  href={href("/compatibility")}
                >
                  {t("catalog.checkCompatibility")} <ArrowRight className="inline-icon" />
                </Link>
              </div>
              <div className="stack-sm">
                <h3>
                  <QrIcon className="inline-icon" /> {t("catalog.readGuide")}
                </h3>
                <p className="muted small" data-app-trim="">{t("catalog.readGuideBody")}</p>
                <Link className="button button-ghost button-small" href={href("/guides")}>
                  {t("catalog.openGuides")} <ArrowRight className="inline-icon" />
                </Link>
              </div>
            </div>
            {guide ? (
              <EditorialGuideCard
                article={guide}
                href={href}
                eyebrow={t("blog.guideEyebrow")}
                linkLabel={t("blog.readGuide")}
              />
            ) : null}
          </section>

          {planFaqs.length > 0 ? (
            <section className="card form" aria-labelledby="plan-faqs" data-app-trim="">
              <h2 id="plan-faqs">{t("plan.faqTitle")}</h2>
              <dl className="faq-list">
                {planFaqs.map(({ question, answer, appQuestion, appAnswer }) => (
                  <div key={question}>
                    <dt className="faq-question">{appQuestion ? <AppText web={question} app={appQuestion} /> : question}</dt>
                    <dd className="faq-answer muted small">{appAnswer ? <AppText web={answer} app={appAnswer} /> : answer}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
      </div>

      {appRedirect ? <AppUnlistedRedirect target={appRedirect} /> : null}
      {related.length > 0 ? (
        <section className="section" aria-labelledby="related-plans" data-play-unlisted={relatedInApp ? undefined : ""}>
          <div className="section-heading">
            <div>
              <p className="eyebrow" data-app-trim="">{t("catalog.sameDestination")}</p>
              <h2 id="related-plans">{t("catalog.compareOther")}</h2>
            </div>
          </div>
          <div className="grid grid-3">
            {related.map((item) => (
              <article
                key={item.id}
                className={`card plan-card accent-${item.accent}`}
                data-play-unlisted={isPlanSoldInApp(item.slug) ? undefined : ""}
              >
                <div className="plan-card-top">
                  <div>
                    <p className="eyebrow">{item.name}</p>
                    <h3>
                      <Link href={href(`/plans/${item.slug}`)}>
                        {t("catalog.planDays", {
                          data: formatData(item.dataMb, t("common.unlimited")),
                          count: item.validityDays,
                        })}
                      </Link>
                    </h3>
                  </div>
                </div>
                <div className="plan-card-bottom">
                  <span className="price" dir="ltr" data-app-price="">
                    {formatMoney(item.priceMinor, item.currency)}
                  </span>
                  <Link className="button button-ghost button-small" href={href(`/plans/${item.slug}`)}>
                    <PlanBuyLabel slug={item.slug} buyNow={t("catalog.buyNow")} details={t("common.details")} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
