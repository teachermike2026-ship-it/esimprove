import type { Metadata } from "next";
import { ChangePasswordForm } from "@/components/auth-forms";
import { ProfileForm, RequestVerificationButton } from "@/components/profile-forms";
import { requireUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { getOrCreateUserPreferences } from "@/lib/user-preferences";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({ path: "/portal/profile", title: t("appAccount.editProfile"), robots: { index: false, follow: false } });
}

/** "Edit profile" of the app's Account tab: the same forms as the website's profile page. */
export default async function EditProfilePage() {
  const { t } = await getI18n();
  const user = await requireUser("/portal/profile/edit");
  const preferences = await getOrCreateUserPreferences(await getDb(), user.id);
  return (
    <div className="stack">
      <h1>{t("appAccount.editProfile")}</h1>
      <ProfileForm
        name={user.name}
        locale={preferences.locale}
        marketingOptIn={preferences.marketingOptIn}
        productUpdatesOptIn={preferences.productUpdatesOptIn}
        orderUpdatesOptIn={preferences.orderUpdatesOptIn}
      />
      <section className="card form" aria-labelledby="edit-email-title">
        <h2 id="edit-email-title">{t("profile.emailVerification")}</h2>
        <RequestVerificationButton verified={Boolean(user.emailVerifiedAt)} email={user.email} />
      </section>
      <ChangePasswordForm />
    </div>
  );
}
