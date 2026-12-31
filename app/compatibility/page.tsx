import type { Metadata } from "next";
import Link from "next/link";
import { CompatibilityChecker } from "@/components/compatibility-checker";
import { ArrowRight, QrIcon } from "@/components/icons";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { absoluteLocalizedUrl } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/config";
import { articleSchema, PAGE_DATES } from "@/lib/page-schema";
import { JsonLd } from "@/components/json-ld";
import { AppText } from "@/components/app-text";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: "/compatibility",
    title: t("compatibility.metaTitle"),
    description: t("compatibility.metaDescription"),
  });
}

export default async function CompatibilityPage() {
  const { t, href, locale } = await getI18n();
  return (
    <>
      <JsonLd
        data={articleSchema({
          title: t("compatibility.title"),
          description: t("compatibility.metaDescription"),
          url: absoluteLocalizedUrl("/compatibility", locale, siteUrl),
          locale,
          ...PAGE_DATES.compatibility,
        })}
      />
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("compatibility.eyebrow")}</p>
          <h1>{t("compatibility.title")}</h1>
          <p className="lead" data-app-trim="">{t("compatibility.lead")}</p>
        </div>
      </div>
      <CompatibilityChecker />
      <div className="callout callout-warning compat-disclaimer">
        <p className="small">
          <AppText web={t("compatibility.illustrativeNote")} app={t("appText.compatibility.illustrativeNote")} />
        </p>
        <p className="small muted">{t("compatibility.lastChecked")}</p>
      </div>
      <section className="section" aria-labelledby="compat-more">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t("compatibility.nextEyebrow")}</p>
            <h2 id="compat-more">{t("compatibility.nextTitle")}</h2>
          </div>
        </div>
        <div className="grid grid-3">
          <article className="card form">
            <h3>
              <QrIcon className="inline-icon" /> {t("compatibility.settingsTitle")}
            </h3>
            <p className="muted small">{t("compatibility.settingsBody")}</p>
          </article>
          <article className="card form">
            <h3>{t("compatibility.unlockedTitle")}</h3>
            <p className="muted small">
              <AppText web={t("compatibility.unlockedBody")} app={t("appText.compatibility.unlockedBody")} />
            </p>
          </article>
          <article className="card form">
            <h3>{t("compatibility.guideTitle")}</h3>
            <p className="muted small">{t("compatibility.guideBody")}</p>
            <Link className="button button-ghost button-small" href={href("/guides")}>
              {t("compatibility.guidesLink")} <ArrowRight className="inline-icon" />
            </Link>
          </article>
        </div>
      </section>
    </>
  );
}
