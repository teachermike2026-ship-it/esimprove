import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "@/components/auth-forms";
import { safeNextPath, signInDestination } from "@/lib/validation";
import { isStaffRole } from "@/lib/auth/roles";
import { AlertIcon, CheckIcon, LockIcon } from "@/components/icons";
import { OAuthButtons, OAuthLegalNote, oauthOffered } from "@/components/oauth-buttons";
import type { TranslationKey } from "@/lib/i18n/dictionaries/en";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { AppAccountMenu } from "@/components/app-account-menu";
import { AppAuthBar } from "@/components/app-auth-bar";
import { AppText } from "@/components/app-text";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: "/login",
    title: t("auth.metaLogin"),
    robots: { index: false, follow: false },
  });
}

const OAUTH_ERROR_KEYS: Record<string, TranslationKey> = {
  unavailable: "oauth.error.unavailable",
  cancelled: "oauth.error.cancelled",
  expired: "oauth.error.expired",
  email_unverified: "oauth.error.emailUnverified",
  admin: "oauth.error.admin",
  conflict: "oauth.error.conflict",
  rate_limited: "oauth.error.rateLimited",
  failed: "oauth.error.failed",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; verified?: string; oauth_error?: string }>;
}) {
  const { next, verified, oauth_error: oauthError } = await searchParams;
  const { t, href } = await getI18n();
  const user = await getCurrentUser();
  if (user) redirect(signInDestination(next, isStaffRole(user.role)));
  const nextPath = safeNextPath(next, "/portal");

  return (
    <div className="auth-layout" data-app-auth="login">
      <AppAuthBar />
      <section className="auth-copy">
        <p className="eyebrow">{t("auth.customerAccount")}</p>
        <h1>{t("auth.loginTitle")}</h1>
        <p className="lead">{t("auth.loginLead")}</p>
        {/* Website only: technical notes are not for the app's customers. */}
        <ul className="check-list" data-web-only="">
          <li>
            <LockIcon className="inline-icon" /> {t("auth.passwordHash")}
          </li>
          <li>
            <LockIcon className="inline-icon" /> {t("auth.sessions")}
          </li>
          <li>
            <LockIcon className="inline-icon" /> {t("auth.adminTotp")}
          </li>
        </ul>
      </section>
      <section className="auth-form">
        {verified === "1" ? (
          <div className="callout callout-success" role="status">
            <CheckIcon className="inline-icon" />
            <p>{t("auth.emailVerifiedNotice")}</p>
          </div>
        ) : null}
        {oauthError ? (
          <div className="form-error" role="alert">
            <AlertIcon className="inline-icon" />
            <span>
              {(() => {
                // Two messages suggest checking out as a guest; inside the Android app they end without it.
                const key = OAUTH_ERROR_KEYS[oauthError] ?? "oauth.error.failed";
                return key === "oauth.error.unavailable" || key === "oauth.error.failed" ? (
                  <AppText web={t(key)} app={t(`appText.${key}`)} />
                ) : (
                  t(key)
                );
              })()}
            </span>
          </div>
        ) : null}
        {oauthOffered() ? (
          <>
            <OAuthButtons next={nextPath} />
            <OAuthLegalNote />
            <p className="oauth-divider">
              <span>{t("oauth.orEmail")}</span>
            </p>
          </>
        ) : null}
        <LoginForm next={nextPath} />
        <p className="form-note" data-web-only="" style={{ textAlign: "center" }}>
          {t("auth.noAccount")}{" "}
          <Link href={`${href("/register")}?next=${encodeURIComponent(nextPath)}`}>
            {t("auth.createCustomerAccount")}
          </Link>
          .{" "}
          <Link href={href("/login/forgot")}>{t("auth.forgotPassword")}</Link>
        </p>
        {/* Android app only: two clear actions, and the settings one tap away. */}
        <div className="es-auth-actions" data-app-only="block" hidden>
          <Link className="es-auth-link" href={href("/login/forgot")}>
            {t("auth.forgotPassword")}
          </Link>
          <Link className="es-auth-second" href={`${href("/register")}?next=${encodeURIComponent(nextPath)}`}>
            {t("appStore.createAccount")}
          </Link>
        </div>
        <details className="es-auth-more" data-app-only="block" hidden>
          <summary>{t("appStore.authMore")}</summary>
          <AppAccountMenu user={null} />
        </details>
      </section>
    </div>
  );
}
