import type { Metadata } from "next";
import Link from "next/link";
import { guides } from "@/lib/guides";
import { guideTranslation } from "@/lib/guide-translations";
import { ArrowRight, ClockIcon } from "@/components/icons";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { absoluteLocalizedUrl } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/config";
import { articleSchema, PAGE_DATES } from "@/lib/page-schema";
import { JsonLd } from "@/components/json-ld";

const GUIDE_TITLE_KEYS: Record<string, string> = {
  "before-you-travel": "guides.beforeYouTravel",
  "install-ios": "guides.installIos",
  "install-android": "guides.installAndroid",
  troubleshooting: "guides.troubleshooting",
};

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: "/guides",
    title: t("guides.metaTitle"),
    description: t("guides.metaDescription"),
  });
}

export default async function GuidesPage() {
  const { t, href, locale } = await getI18n();
  return (
    <>
      <JsonLd
        data={articleSchema({
          title: t("guides.title"),
          description: t("guides.metaDescription"),
          url: absoluteLocalizedUrl("/guides", locale, siteUrl),
          locale,
          ...PAGE_DATES.guides,
          parts: guides.map((guide) => ({
            name: GUIDE_TITLE_KEYS[guide.slug] ? t(GUIDE_TITLE_KEYS[guide.slug]!) : guideTranslation(guide.slug, locale)?.title ?? guide.title,
            url: absoluteLocalizedUrl(`/guides/${guide.slug}`, locale, siteUrl),
          })),
        })}
      />
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("guides.eyebrow")}</p>
          <h1>{t("guides.title")}</h1>
          <p className="lead" data-app-trim="">{t("guides.lead")}</p>
          <p className="muted small">{t("guides.contentNotice")}</p>
        </div>
      </div>
      <div className="grid grid-2">
        {guides.map((guide) => {
          const minutes = /(\d+)/.exec(guide.readingTime)?.[1];
          const titleKey = GUIDE_TITLE_KEYS[guide.slug];
          const translated = guideTranslation(guide.slug, locale);
          return (
            <article key={guide.slug} className="card form">
              <p className="eyebrow">
                <ClockIcon className="inline-icon" />{" "}
                {minutes ? t("guides.readingTime", { minutes }) : guide.readingTime}
              </p>
              <h2>
                <Link href={href(`/guides/${guide.slug}`)}>
                  {titleKey ? t(titleKey) : translated?.title ?? guide.title}
                </Link>
              </h2>
              <p className="muted">{translated?.summary ?? guide.summary}</p>
              <Link
                className="button button-ghost button-small"
                href={href(`/guides/${guide.slug}`)}
              >
                {t("guides.readGuide")} <ArrowRight className="inline-icon" />
              </Link>
            </article>
          );
        })}
      </div>
    </>
  );
}
