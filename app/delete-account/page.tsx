import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { BusinessDetails, PrivacyContact } from "@/components/legal-document";
import { ClockIcon, LockIcon, AlertIcon, UserIcon } from "@/components/icons";
import { LEGAL_CONTACT_EMAIL } from "@/lib/legal-profile";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";
import {
  ACCOUNT_DELETION_FORM_ANCHOR,
  ACCOUNT_DELETION_PAGE_PATH,
  ACCOUNT_DELETION_REQUEST_PATH,
} from "@/lib/account-deletion";

/**
 * Public account-deletion page (Google Play "web link resource" requirement,
 * https://support.google.com/googleplay/android-developer/answer/13327111).
 * Reachable without signing in. It starts the existing privacy-request
 * deletion flow, which keeps its rate limits and identity verification; no
 * new deletion endpoint exists. Facts must match performRetentionAwareDeletion
 * in lib/privacy-requests.ts and the privacy policy's retention section.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: ACCOUNT_DELETION_PAGE_PATH,
    title: t("deleteAccount.metaTitle"),
    description: t("deleteAccount.metaDescription"),
    robots: { index: false, follow: true },
  });
}

export const dynamic = "force-dynamic";

function withEmail(text: string, email: ReactNode): ReactNode {
  const index = text.indexOf("{email}");
  if (index === -1) return text;
  return (
    <>
      {text.slice(0, index)}
      {email}
      {text.slice(index + "{email}".length)}
    </>
  );
}

export default async function DeleteAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string | string[] }>;
}) {
  const { deleted } = await searchParams;
  const { t, href } = await getI18n();
  const user = await getCurrentUser();
  const formHref = href(ACCOUNT_DELETION_REQUEST_PATH + ACCOUNT_DELETION_FORM_ANCHOR);
  const emailNode = <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>;

  return (
    <div className="legal-page">
      <header className="legal-header">
        <p className="eyebrow">{t("deleteAccount.eyebrow")}</p>
        <h1>{t("deleteAccount.heading")}</h1>
        <p className="lead">{t("deleteAccount.lead")}</p>
      </header>

      {deleted === "1" && !user ? (
        <div className="callout callout-success section-tight" role="status">
          <p>{t("deleteAccount.done")}</p>
        </div>
      ) : null}

      <section className="card form section-tight" aria-labelledby="delete-quick-title">
        <h2 id="delete-quick-title">{t("deleteAccount.quickTitle")}</h2>
        <ol className="simple-list">
          <li>{t("deleteAccount.quick1")}</li>
          <li>{t("deleteAccount.quick2")}</li>
          <li>{t("deleteAccount.quick3")}</li>
        </ol>
        <div className="hero-actions">
          <Link
            className="button"
            href={user ? href("/portal/profile/delete") : `${href("/login")}?next=${encodeURIComponent(href("/portal/profile/delete"))}`}
          >
            {t("deleteAccount.quickCta")}
          </Link>
        </div>
      </section>

      <section className="card form section-tight" aria-labelledby="delete-steps-title">
        <h2 id="delete-steps-title">
          <UserIcon className="inline-icon" /> {t("deleteAccount.stepsTitle")}
        </h2>
        <ol className="simple-list">
          <li>{t("deleteAccount.step1")}</li>
          <li>{t("deleteAccount.step2")}</li>
          <li>{t("deleteAccount.step3")}</li>
          <li>{t("deleteAccount.step4")}</li>
        </ol>
        <div className="hero-actions">
          <Link className="button" href={formHref}>
            {user ? t("deleteAccount.ctaSignedIn") : t("deleteAccount.ctaForm")}
          </Link>
          {user ? null : (
            <Link
              className="button button-secondary"
              href={`${href("/login")}?next=${encodeURIComponent(href(ACCOUNT_DELETION_REQUEST_PATH))}`}
            >
              {t("deleteAccount.ctaSignIn")}
            </Link>
          )}
        </div>
        <p className="small muted">{withEmail(t("deleteAccount.emailOption"), emailNode)}</p>
      </section>

      <div className="privacy-request-grid section-tight">
        <section className="card form" aria-labelledby="delete-deleted-title">
          <h2 id="delete-deleted-title">
            <LockIcon className="inline-icon" /> {t("deleteAccount.deletedTitle")}
          </h2>
          <ul className="simple-list">
            <li>{t("deleteAccount.deleted1")}</li>
            <li>{t("deleteAccount.deleted2")}</li>
            <li>{t("deleteAccount.deleted3")}</li>
            <li>{t("deleteAccount.deleted4")}</li>
          </ul>
        </section>
        <section className="card form" aria-labelledby="delete-kept-title">
          <h2 id="delete-kept-title">{t("deleteAccount.keptTitle")}</h2>
          <ul className="simple-list">
            <li>{t("deleteAccount.kept1")}</li>
            <li>{t("deleteAccount.kept2")}</li>
            <li>{t("deleteAccount.kept3")}</li>
            {/* USDT (website only): not shown in the Android app. */}
            <li data-app-purchase-ui="">{t("deleteAccount.kept4")}</li>
          </ul>
        </section>
      </div>

      <section className="card form section-tight" aria-labelledby="delete-timing-title">
        <h2 id="delete-timing-title">
          <ClockIcon className="inline-icon" /> {t("deleteAccount.timingTitle")}
        </h2>
        <p>{t("deleteAccount.timingBody")}</p>
        <h2 id="delete-before-title">
          <AlertIcon className="inline-icon" /> {t("deleteAccount.beforeTitle")}
        </h2>
        <p>{t("deleteAccount.beforeBody")}</p>
        <p>
          <Link href={href("/legal/privacy")}>{t("deleteAccount.privacyLink")}</Link>
          {" · "}
          <Link href={href("/legal/refunds")}>{t("deleteAccount.refundLink")}</Link>
        </p>
      </section>

      <BusinessDetails />
      <PrivacyContact />
    </div>
  );
}
