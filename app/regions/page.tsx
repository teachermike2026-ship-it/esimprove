import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { getRegions } from "@/lib/catalog";
import { formatMoney } from "@/lib/money";
import { AppText } from "@/components/app-text";
import { ArrowRight, GlobeIcon } from "@/components/icons";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { absoluteLocalizedUrl } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/config";
import { collectionSchema } from "@/lib/page-schema";
import { JsonLd } from "@/components/json-ld";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: "/regions",
    title: t("regions.metaTitle"),
    description: t("regions.metaDescription"),
  });
}

export default async function RegionsPage() {
  const { t, href, locale } = await getI18n();
  const db = await getDb();
  const regions = await getRegions(db);
  const destinationCount = regions.reduce(
    (total, region) => total + region.destinationCount,
    0,
  );
  const planCount = regions.reduce((total, region) => total + region.planCount, 0);

  return (
    <div className="es-page">
      <JsonLd
        data={collectionSchema({
          title: t("regions.metaTitle"),
          description: t("regions.metaDescription"),
          url: absoluteLocalizedUrl("/regions", locale, siteUrl),
          locale,
          items: regions.map((region) => ({
            name: t(`region.${region.slug}`),
            url: absoluteLocalizedUrl(`/regions/${region.slug}`, locale, siteUrl),
          })),
        })}
      />
      <section className="es-page-hero" aria-labelledby="regions-title">
        <p className="es-eyebrow">{t("regions.eyebrow")}</p>
        <h1 id="regions-title">
          {t("regions.title")} <span className="es-green">{t("regions.titleGreen")}</span>
        </h1>
        <p className="es-page-lead">
          <AppText
            web={t("regions.lead", {
              regions: regions.length,
              destinations: destinationCount,
              plans: planCount,
            })}
            app={t("appCatalogue.regions.lead")}
          />
        </p>
        <div className="es-page-actions">
          <Link className="es-button es-button-primary" href={href("/destinations")}>
            {t("regions.browseAll")} <ArrowRight />
          </Link>
          <Link className="es-button es-button-secondary" href={href("/plans")}>
            {t("regions.compareEvery")}
          </Link>
        </div>
      </section>

      <section className="es-page-section" aria-labelledby="region-list-title">
        <div className="es-page-section-head">
          <p className="es-eyebrow">{t("regions.chooseEyebrow")}</p>
          <h2 id="region-list-title">{t("regions.catalogue")}</h2>
          <p>{t("regions.catalogueBody")}</p>
        </div>
        <div className="es-page-grid es-page-grid-3">
          {regions.map((region) => (
            <Link
              key={region.id}
              className="es-region-tile"
              href={href(`/regions/${region.slug}`)}
            >
              <span className="es-region-tile-icon">
                <GlobeIcon />
              </span>
              <span className="es-region-tile-copy">
                <small>
                  {t("regions.destinationPlans", {
                    destinations: region.destinationCount,
                    plans: region.planCount,
                  })}
                </small>
                <strong>{region.name}</strong>
                <span>{region.description}</span>
              </span>
              <span className="es-region-tile-footer">
                <span dir="ltr">
                  {region.fromPriceMinor !== null ? (
                    <AppText
                      web={t("regions.fromPrice", {
                        price: formatMoney(region.fromPriceMinor, "USD"),
                      })}
                      app={t("regions.seePlans")}
                    />
                  ) : (
                    t("regions.seePlans")
                  )}
                </span>
                <ArrowRight />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
