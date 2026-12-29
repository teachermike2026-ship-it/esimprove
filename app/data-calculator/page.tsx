import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PlanCard } from "@/components/plan-card";
import { ArrowRight } from "@/components/icons";
import { getDestinationBySlug, getDestinations, getPlansForDestination } from "@/lib/catalog";
import { siteUrl } from "@/lib/config";
import { DAILY_GB, estimateData, MAX_DAYS, MAX_ROAMING, parseCalculatorInput, plansThatFit, VIDEO_HOURS } from "@/lib/data-calculator";
import { getDb } from "@/lib/db/client";
import { absoluteLocalizedUrl, localizedCountryName } from "@/lib/i18n/config";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { getI18n } from "@/lib/i18n/server";
import { formatData, formatMoney } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: "/data-calculator",
    title: t("calc.metaTitle"),
    description: t("calc.metaDescription"),
  });
}

/** A plain GET form: the answer is made on the server, so it works without JavaScript. */
export default async function DataCalculatorPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, { t, href, locale }, db] = await Promise.all([searchParams, getI18n(), getDb()]);
  const input = parseCalculatorInput(params);
  const [destinations, row] = await Promise.all([
    getDestinations(db),
    input.destination ? getDestinationBySlug(db, input.destination) : null,
  ]);
  const options = destinations
    .filter((item) => item.planCount > 0)
    .map((item) => ({
      slug: item.slug,
      name: localizedCountryName(item.countryCode, locale, item.name),
      listed: (item.appPlanCount ?? item.planCount) > 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));

  const country = row ? localizedCountryName(row.destination.countryCode, locale, row.destination.name) : "";
  const estimate = estimateData(input);
  const fits = row ? plansThatFit(await getPlansForDestination(db, row.destination.id), estimate, input.days) : [];
  const total = formatData(estimate.totalMb);
  const dayCount = input.days === 1 ? t("dest.oneDay") : t("dest.daysSingle", { days: input.days });
  const best = fits[0];
  const roamingTotal = input.roamingMinor === null ? null : input.roamingMinor * input.days;
  const saved = roamingTotal !== null && best ? roamingTotal - best.priceMinor : 0;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: t("calc.title"),
          description: t("calc.metaDescription"),
          url: absoluteLocalizedUrl("/data-calculator", locale, siteUrl),
          applicationCategory: "TravelApplication",
          operatingSystem: "Any",
          isAccessibleForFree: true,
          inLanguage: locale,
        }}
      />
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("calc.eyebrow")}</p>
          <h1>{t("calc.title")}</h1>
          <p className="lead">{t("calc.lead")}</p>
        </div>
      </div>
      <div className="compat-grid">
        <form className="card form" action={`${href("/data-calculator")}#result`} method="get">
          <div className="field">
            <label htmlFor="calc-to">{t("calc.to")}</label>
            <select id="calc-to" name="to" required defaultValue={row?.destination.slug ?? ""}>
              <option value="">{t("calc.choose")}</option>
              {options.map((item) => (
                <option key={item.slug} value={item.slug} data-play-unlisted={item.listed ? undefined : ""}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="calc-days">{t("calc.days")}</label>
            <input id="calc-days" name="days" type="number" inputMode="numeric" min={1} max={MAX_DAYS} required defaultValue={input.days} />
          </div>
          <div className="field">
            <label htmlFor="calc-usage">{t("calc.usage")}</label>
            <select id="calc-usage" name="usage" defaultValue={input.usage}>
              {(Object.keys(DAILY_GB) as Array<keyof typeof DAILY_GB>).map((level) => (
                <option key={level} value={level}>
                  {t(`calc.${level}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="calc-video">{t("calc.video")}</label>
            <select id="calc-video" name="video" defaultValue={String(input.video)}>
              {VIDEO_HOURS.map((hours) => (
                <option key={hours} value={String(hours)}>
                  {hours === 0 ? t("calc.videoNone") : hours === 0.5 ? t("calc.videoHalf") : t("calc.videoHours", { hours })}
                </option>
              ))}
            </select>
          </div>
          <div className="field" data-app-price="">
            <label htmlFor="calc-roaming">{t("calc.roaming")}</label>
            <input
              id="calc-roaming"
              name="roaming"
              type="number"
              inputMode="decimal"
              min={0}
              max={MAX_ROAMING}
              step="0.01"
              defaultValue={input.roamingMinor === null ? "" : input.roamingMinor / 100}
            />
          </div>
          <button className="button" type="submit">
            {t("calc.submit")}
          </button>
        </form>

        <div className="card compat-result" id="result">
          {row ? (
            <>
              <span className="badge badge-neutral">
                {country} · {dayCount}
              </span>
              <h2>{t("calc.resultTitle", { data: total })}</h2>
              <p>{t("calc.resultBody")}</p>
              {roamingTotal !== null && best ? (
                <div className="callout" data-app-price="">
                  <p>
                    {t("calc.roamingTotal", { price: formatMoney(roamingTotal), time: dayCount })}{" "}
                    {t("calc.esimPrice", { price: formatMoney(best.priceMinor, best.currency) })}{" "}
                    <strong>
                      {saved > 0 ? t("calc.saved", { price: formatMoney(saved) }) : t("calc.notSaved")}
                    </strong>
                  </p>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <h2>{t("calc.howTitle")}</h2>
              <p>{t("calc.howBody")}</p>
            </>
          )}
          {locale === "en" ? (
            <p>
              <Link href={href("/blog/how-much-data-do-i-need-travel")}>{t("calc.guideLink")}</Link>
            </p>
          ) : null}
        </div>
      </div>

      {row ? (
        <section className="section" aria-labelledby="calc-plans">
          <div className="section-heading">
            <div>
              <h2 id="calc-plans">{t("calc.plansTitle", { country })}</h2>
              {fits.length === 0 ? <p>{t("calc.noPlan", { data: total, time: dayCount })}</p> : null}
            </div>
          </div>
          {fits.length ? (
            <div className="grid grid-3">
              {fits.map((plan) => (
                <PlanCard key={plan.id} plan={plan} />
              ))}
            </div>
          ) : null}
          <p className="section">
            <Link className="button button-ghost" href={href(`/destinations/${row.destination.slug}`)}>
              {t("calc.allPlans", { country })} <ArrowRight className="inline-icon" />
            </Link>
          </p>
        </section>
      ) : null}
    </>
  );
}
