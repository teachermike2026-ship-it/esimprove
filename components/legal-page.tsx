import { captchaSiteKey } from "@/lib/captcha";
import { clarityProjectId } from "@/lib/clarity";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LegalBody, LegalProfile, renderInline } from "@/components/legal-content";
import { getDb } from "@/lib/db/client";
import { localeDescriptors } from "@/lib/i18n/config";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { getI18n } from "@/lib/i18n/server";
import {
  LEGAL_DOC_PATHS,
  legalDoc,
  legalProfile,
  type LegalContext,
  type LegalDocKey,
} from "@/lib/legal-content";
import { APP_PAYMENTS_PAGE_NOTE, appCookieConsentVariants, appLegalVariants, appProfileVariants } from "@/lib/legal-content/app-variants";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_DOCUMENT_VERSION,
  LEGAL_EFFECTIVE_DATE,
} from "@/lib/legal-profile";
import { postHogConfig } from "@/lib/observability/posthog-config";
import { loadSeoSettings } from "@/lib/seo";

/** PostHog Cloud region from its API host; a custom or proxy host is left unnamed. */
function posthogRegionFromHost(host: string): "US" | "EU" | undefined {
  if (/^https:\/\/(us|us-assets)\.i\.posthog\.com$/.test(host)) return "US";
  if (/^https:\/\/(eu|eu-assets)\.i\.posthog\.com$/.test(host)) return "EU";
  return undefined;
}

/** Documents whose wording depends on whether Google Analytics is configured. */
const NEEDS_GA4: LegalDocKey[] = ["privacy", "cookies"];

async function legalContext(key: LegalDocKey): Promise<LegalContext> {
  let ga4Configured = false;
  if (NEEDS_GA4.includes(key)) {
    const seo = await loadSeoSettings(await getDb());
    ga4Configured = Boolean(seo.ga4MeasurementId && /^G-[A-Z0-9]{6,}$/i.test(seo.ga4MeasurementId));
  }
  const posthog = postHogConfig();
  return {
    email: LEGAL_CONTACT_EMAIL,
    ga4Configured,
    clarityConfigured: clarityProjectId() !== "",
    captchaConfigured: captchaSiteKey() !== "",
    posthogConfigured: posthog.enabled,
    posthogRegion: posthogRegionFromHost(posthog.host),
  };
}

export async function legalMetadata(key: LegalDocKey): Promise<Metadata> {
  const { locale } = await getI18n();
  const doc = legalDoc(locale, key, { email: LEGAL_CONTACT_EMAIL, ga4Configured: false });
  return localizedMetadata({ path: LEGAL_DOC_PATHS[key], title: doc.title, description: doc.description });
}

export async function LegalPage({ docKey, children }: { docKey: LegalDocKey; children?: ReactNode }) {
  const { locale, t, href } = await getI18n();
  const ctx = await legalContext(docKey);
  const doc = legalDoc(locale, docKey, ctx);
  const profile = legalProfile(locale, ctx);
  const appOnlyNote = docKey === "payments" ? APP_PAYMENTS_PAGE_NOTE[locale] : null;
  const effective = new Intl.DateTimeFormat(localeDescriptors[locale].intlLocale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${LEGAL_EFFECTIVE_DATE}T00:00:00Z`));

  return (
    <div className="legal-page">
      <header className="legal-header">
        <p className="eyebrow">{t("legal.eyebrow")}</p>
        <h1>{doc.title}</h1>
        {/* The payment terms (card and USDT) are replaced by one Google Play note in the Android app. */}
        <p className="lead" {...(appOnlyNote ? { "data-app-legal-web": "" } : {})}>
          {renderInline(doc.intro, ctx.email, href)}
        </p>
        {appOnlyNote ? (
          <p className="lead" data-app-legal-app="" hidden>
            {renderInline(appOnlyNote, ctx.email, href)}
          </p>
        ) : null}
        <dl className="legal-meta">
          <div>
            <dt>{t("legal.documentVersion")}</dt>
            <dd>{LEGAL_DOCUMENT_VERSION}</dd>
          </div>
          <div>
            <dt>{t("legal.effectiveDate")}</dt>
            <dd>{effective}</dd>
          </div>
        </dl>
        <p className="small muted">{profile.translationNote}</p>
      </header>

      {appOnlyNote ? (
        <div data-app-legal-web="">
          <LegalBody doc={doc} email={ctx.email} href={href} contentsLabel={t("legal.contents")} />
        </div>
      ) : (
        <LegalBody
          doc={doc}
          email={ctx.email}
          href={href}
          contentsLabel={t("legal.contents")}
          appVariants={appLegalVariants(docKey, locale)}
          moreAppVariants={docKey === "cookies" ? appCookieConsentVariants(locale) : undefined}
        />
      )}
      {children}
      <LegalProfile profile={profile} email={ctx.email} href={href} appVariants={appProfileVariants(locale)} />
    </div>
  );
}
