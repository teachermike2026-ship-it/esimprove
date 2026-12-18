import type { Metadata } from "next";
import Link from "next/link";
import { AppMyEsims, type AppEsimView } from "@/components/app-my-esims";
import { listAppEsims, esimTime } from "@/lib/app-my-esims";
import { appDataLabel, appDaysPhrase } from "@/lib/app-plan-line";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { getI18n } from "@/lib/i18n/server";
import { formatDateOnly } from "@/lib/money";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: "/my-esims",
    title: t("appStore.esimsTitle"),
    robots: { index: false, follow: false },
  });
}

/**
 * Android app: the My eSIMs tab. Signed-in customers see their own eSIMs;
 * everyone sees the plans they liked on this phone. The website keeps its
 * account pages, so a website visitor is pointed there.
 */
export default async function MyEsimsPage() {
  const { t, href, htmlLang } = await getI18n();
  const user = await getCurrentUser();
  const now = new Date();
  const esims: AppEsimView[] = user
    ? (await listAppEsims(await getDb(), user.id)).map((esim) => {
        const time = esimTime(esim, now);
        const installed = Boolean(esim.activatedAt) || esim.status === "active";
        return {
          id: esim.id,
          planName: esim.planName,
          data: `${appDataLabel(esim.dataMb)} · ${appDaysPhrase(t, esim.validityDays)}`,
          countryCode: esim.countryCode,
          installed,
          daysLeft: installed && time ? time.daysLeft : null,
          used: installed && time ? time.used : null,
          validUntil: esim.expiresAt ? formatDateOnly(esim.expiresAt, htmlLang) : null,
        };
      })
    : [];

  return (
    <>
      <div data-app-only="block" hidden>
        <AppMyEsims signedIn={Boolean(user)} esims={esims} />
      </div>
      <div data-web-only="">
        <h1>{t("appStore.esimsTitle")}</h1>
        <p>
          <Link className="button" href={href(user ? "/portal" : "/login?next=/portal")}>
            {t("footer.myEsims")}
          </Link>
        </p>
      </div>
    </>
  );
}
