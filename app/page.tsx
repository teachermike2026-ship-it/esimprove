import type { Metadata } from "next";
import { headers } from "next/headers";
import { AppShop } from "@/components/app-shop/app-shop";
import { WebsiteFactsOnly } from "@/components/app-part";
import { DestinationSearch } from "@/components/home/destination-search";
import { HomeCountryCards } from "@/components/home/country-cards";
import { PaymentBar } from "@/components/home/payment-bar";
import { TravelArt } from "@/components/home/travel-art";
import "@/components/home/travel-hero.css";
import { ANDROID_APP_SOURCE_PARAM, androidPurchaseMode } from "@/lib/android-app";
import { appShopEarlyLoadScript } from "@/lib/app-shop-data";
import { isAppStoreRequest } from "@/lib/app-store-link";
import { getDestinations, getPlansForDestination } from "@/lib/catalog";
import { getDb } from "@/lib/db/client";
import { destinationSearchNames, type SearchDestination } from "@/lib/destination-search";
import { isCountryCode } from "@/lib/flags";
import { homeCountries, samplePlan } from "@/lib/home-countries";
import { localizedCountryName } from "@/lib/i18n/config";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { getI18n } from "@/lib/i18n/server";
import { playCountryCodes, touristRank } from "@/lib/play-billing/app-destinations";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: "/",
    title: t("home.metaTitle"),
    description: t("home.metaDescription"),
    absoluteTitle: true,
  });
}

/**
 * The Android app opens this address with its start parameter and then shows
 * the Store only, so the website home page below is neither read from the
 * database nor sent to the phone. Without the parameter (the website, search
 * engines) the page is complete, as always.
 */
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  if (androidPurchaseMode() !== "in_app" && isAppStoreRequest(query[ANDROID_APP_SOURCE_PARAM])) {
    const { locale } = await getI18n();
    const nonce = (await headers()).get("x-nonce") ?? undefined;
    return (
      <>
        {/* The plan list starts loading now, not after the page's scripts. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: appShopEarlyLoadScript(locale) }} />
        <AppShop />
        {/* Keeps the home page's full-width layout (globals.css, .page-main:has(> .es-home)). */}
        <div className="es-home" hidden />
      </>
    );
  }
  return <WebsiteHome />;
}

async function WebsiteHome() {
  const { t, locale } = await getI18n();
  const db = await getDb();
  const destinations = await getDestinations(db);
  const countries = destinations.filter((destination) => isCountryCode(destination.countryCode));

  // Five well-known countries, each with one real plan of about 1 GB for a week.
  const cards = (
    await Promise.all(
      homeCountries(countries).map(async (destination) => {
        const plan = samplePlan(await getPlansForDestination(db, destination.id));
        return plan
          ? {
              slug: destination.slug,
              code: destination.countryCode.trim().toUpperCase(),
              name: localizedCountryName(destination.countryCode, locale, destination.name),
              dataMb: plan.dataMb,
              days: plan.validityDays,
              priceMinor: plan.priceMinor,
              currency: plan.currency,
            }
          : null;
      }),
    )
  ).filter((card) => card !== null);

  // Search dropdown: every single-country destination, named in four languages plus common names.
  const appCodes = playCountryCodes();
  const searchDestinations: SearchDestination[] = countries.map((destination) => {
    const code = destination.countryCode.toUpperCase();
    return {
      slug: destination.slug,
      code,
      label: localizedCountryName(code, locale, destination.name),
      names: destinationSearchNames(code, destination.name),
      // Shown in the Android app only with plans in the Google Play list.
      app: destination.appPlanCount === undefined ? appCodes.has(code) : destination.appPlanCount > 0,
      rank: touristRank(code),
    };
  });

  return (
    <>
    {/* Android app only: the Shop tab replaces everything below (app/android-app-shop.css). */}
    <AppShop />
    <div className="es-home">
      <section className="es-travel" aria-labelledby="hero-title">
        <div className="es-travel-top">
          <TravelArt />
          <div className="es-travel-copy">
            <h1 id="hero-title">
              <span>{t("home.travel.title")}</span> {t("home.travel.titleEnd")}
            </h1>
            <p>{t("home.travel.lead")}</p>
            <DestinationSearch id="hero-search" destinations={searchDestinations} />
          </div>
        </div>
        <WebsiteFactsOnly>
          <HomeCountryCards cards={cards} countryCount={countries.length} />
        </WebsiteFactsOnly>
        <PaymentBar />
      </section>
    </div>
    </>
  );
}
