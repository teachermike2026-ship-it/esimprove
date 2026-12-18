import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccountForm } from "@/components/app-account-forms";
import { requireUser } from "@/lib/auth/guards";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({ path: "/portal/profile", title: t("profile.deleteTitle"), robots: { index: false, follow: false } });
}

/**
 * The customer deletes their account (Google Play needs this inside the app).
 * The lists match performRetentionAwareDeletion and /delete-account.
 */
export default async function DeleteOwnAccountPage() {
  const { t, href } = await getI18n();
  const user = await requireUser("/portal/profile/delete");
  return (
    <div className="stack">
      <h1>{t("profile.deleteTitle")}</h1>
      <p className="lead">{t("appAccount.deleteLead")}</p>
      <section className="card form" aria-labelledby="own-deleted-title">
        <h2 id="own-deleted-title">{t("deleteAccount.deletedTitle")}</h2>
        <ul className="simple-list">
          <li>{t("deleteAccount.deleted1")}</li>
          <li>{t("deleteAccount.deleted2")}</li>
          <li>{t("deleteAccount.deleted3")}</li>
          <li>{t("deleteAccount.deleted4")}</li>
        </ul>
        <h2>{t("deleteAccount.keptTitle")}</h2>
        <ul className="simple-list">
          <li>{t("deleteAccount.kept1")}</li>
          <li>{t("deleteAccount.kept2")}</li>
          <li>{t("deleteAccount.kept3")}</li>
        </ul>
        <h2>{t("deleteAccount.beforeTitle")}</h2>
        <p>{t("deleteAccount.beforeBody")}</p>
        <p>
          <Link href={href("/legal/privacy")}>{t("deleteAccount.privacyLink")}</Link>
        </p>
      </section>
      <DeleteAccountForm email={user.email} />
      <Link className="button button-ghost" href={href("/portal/profile")}>
        {t("appAccount.keepAccount")}
      </Link>
    </div>
  );
}
