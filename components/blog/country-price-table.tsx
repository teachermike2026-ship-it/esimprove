import Link from "next/link";
import type { Database } from "@/lib/db/client";
import { getDestinationBySlug, getPlansForDestination } from "@/lib/catalog";
import { destinationFacts } from "@/lib/destination-facts";
import { localizedCountryName, type Locale } from "@/lib/i18n/config";
import { formatData, formatMoney } from "@/lib/money";

/** Live price table for an article about one country. Website prices, so the Android app hides it (data-app-price). */
export async function CountryPriceTable({
  db,
  slug,
  t,
  href,
  locale,
}: {
  db: Database;
  slug: string;
  t: (key: string, vars?: Record<string, string | number>) => string;
  href: (path: string) => string;
  locale: Locale;
}) {
  const row = await getDestinationBySlug(db, slug);
  const facts = row && destinationFacts(await getPlansForDestination(db, row.destination.id));
  if (!row || !facts?.priceBySize.length) return null;
  const country = localizedCountryName(row.destination.countryCode, locale, row.destination.name);
  return (
    <section data-app-price="" aria-labelledby="country-prices">
      <h2 id="country-prices">{t("dest.sizesTitle", { country })}</h2>
      <div className="blog-table-scroll" tabIndex={0} role="region" aria-labelledby="country-prices">
        <table className="blog-table">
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
                <td>{plan.validityDays === 1 ? t("dest.oneDay") : t("dest.daysSingle", { days: plan.validityDays })}</td>
                <td dir="ltr">{formatMoney(plan.priceMinor, facts.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="blog-editorial-note">{t("dest.sizesNote")}</p>
    </section>
  );
}
