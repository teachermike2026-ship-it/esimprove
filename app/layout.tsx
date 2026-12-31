import type { Metadata, Viewport } from "next";
import { Cairo, Inter } from "next/font/google";
import { headers } from "next/headers";
import { cache } from "react";
import "./globals.css";
import "./touch.css";
import "./android-app.css";
import "./android-app-check.css";
import "./android-app-legal.css";
import "./android-app-simple.css";
import "./android-app-play-list.css";
import "./destination-search.css";
import "./plan-choices.css";
import "./trustpilot.css";
import "./travel-guides.css";
import "./header-controls.css";
import "./dark-mode.generated.css";
import "./dark-mode.css";
import "./android-app-tabs.css";
import "./android-app-shop.css";
import "./android-app-ui.css";
import "./android-app-native.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SiteChrome } from "@/components/site-chrome";
import { AppTabBar } from "@/components/app-tab-bar";
import { I18nProvider } from "@/components/i18n-provider";
import { ServiceWorkerRegistrar } from "@/components/service-worker-registrar";
import { TrustpilotScript } from "@/components/trustpilot";
import { ClarityLoader } from "@/components/clarity";
import { clarityProjectId } from "@/lib/clarity";
import { androidAppBootScript, androidPurchaseMode, playCheckoutCheckScript } from "@/lib/android-app";
import { consentBootScript } from "@/lib/consent-boot";
import { appBarBootScript, themeBootScript } from "@/lib/theme";
import {
  AnalyticsTracker,
  ConsentManager,
  Ga4Loader,
} from "@/components/analytics-tracker";
import { noIndex, siteName, siteUrl } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { defaultLegalSettings, loadLegalSettings, type LegalSettingsRow } from "@/lib/legal";
import {
  buildSiteJsonLd,
  withOrganizationDefaults,
  loadSeoSettings,
  titleTemplateForNext,
  type SeoSettings,
} from "@/lib/seo";
import { getI18n } from "@/lib/i18n/server";
import { clientDictionary } from "@/lib/i18n/client-dictionary";
import {
  absoluteLocalizedUrl,
  localeDescriptors,
  localeOg,
  locales,
} from "@/lib/i18n/config";
import { DEFAULT_OG_IMAGE } from "@/lib/i18n/metadata";
import { PlayBillingRecovery } from "@/components/play-billing-buy";

// Every HTML response carries a per-request CSP nonce (proxy.ts → x-nonce) and
// the locale header, so pages cannot be statically rendered or ISR-cached.
export const dynamic = "force-dynamic";

// Two font families only, so pages stay fast. Both are variable fonts (one
// file per alphabet covers every weight) and are served from this site.
// Inter: English, Spanish and French, on the website and in the app. The
// "latin" file already has every letter these three languages use (é, ñ, ç, œ).
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
  fallback: ["Segoe UI", "system-ui", "sans-serif"],
});

// Cairo: Arabic letters (Inter has none). Its Arabic file is about 31 KB, against
// 162 KB for Noto Sans Arabic. Not preloaded, so English, Spanish and French
// pages never download it; Arabic pages fetch it on first use.
// No fallback font of its own: Cairo's file covers Arabic letters only, so
// Latin letters and digits must go on to Inter, not to a stand-in font.
const cairo = Cairo({
  subsets: ["arabic"],
  display: "swap",
  variable: "--font-arabic",
  preload: false,
  adjustFontFallback: false,
});



// Android status bar / task switcher colour (matches app/manifest.ts).
// viewport-fit=cover is deliberately not set: it would draw sticky bottom
// controls under Android's gesture bar without safe-area padding.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

// Deduplicated per request: generateMetadata and the layout both need these.
const safeSettings = cache(async (): Promise<SeoSettings | null> => {
  try {
    const db = await getDb();
    return await loadSeoSettings(db);
  } catch {
    return null;
  }
});

const safeLegalSettings = cache(async (): Promise<LegalSettingsRow> => {
  try {
    const db = await getDb();
    return await loadLegalSettings(db);
  } catch {
    return defaultLegalSettings();
  }
});

export async function generateMetadata(): Promise<Metadata> {
  const [settings, i18n] = await Promise.all([safeSettings(), getI18n()]);
  const resolvedName = settings?.siteName || siteName;
  const title = settings?.homepageTitle || i18n.t("home.metaTitle");
  const description = settings?.homepageDescription || i18n.t("home.metaDescription");
  const base = settings?.canonicalBase || siteUrl;
  const ogDescription = settings?.defaultOgDescription || description;
  const ogTitle = settings?.defaultOgTitle || title;
  const ogImage = settings?.defaultOgImage || DEFAULT_OG_IMAGE.url;
  const verification = settings?.gscVerificationToken;
  const pathname = i18n.pathname || "/";
  const languages = Object.fromEntries(
    locales.map((code) => [code, absoluteLocalizedUrl(pathname, code, base)]),
  );
  languages["x-default"] = absoluteLocalizedUrl(pathname, "en", base);
  const currentUrl = absoluteLocalizedUrl(pathname, i18n.locale, base);

  return {
    metadataBase: new URL(base),
    title: {
      default: title,
      template: settings ? titleTemplateForNext(settings) : `%s · ${resolvedName}`,
    },
    description,
    applicationName: resolvedName,
    alternates: {
      canonical: currentUrl,
      languages,
    },
    ...(settings?.faviconUrl ? { icons: { icon: settings.faviconUrl } } : {}),
    // Search engine ownership checks: Google token from SEO settings, Bing
    // (msvalidate.01) and Yandex from env vars. Each is a public meta tag.
    ...(verification || process.env.BING_SITE_VERIFICATION || process.env.YANDEX_SITE_VERIFICATION
      ? {
          verification: {
            ...(verification ? { google: verification } : {}),
            ...(process.env.YANDEX_SITE_VERIFICATION ? { yandex: process.env.YANDEX_SITE_VERIFICATION } : {}),
            ...(process.env.BING_SITE_VERIFICATION
              ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } }
              : {}),
          },
        }
      : {}),
    robots: noIndex
      ? { index: false, follow: false, nocache: true }
      : settings?.indexDefault === false
        ? { index: false, follow: false }
        : {
            index: true,
            follow: true,
            googleBot: {
              index: true,
              follow: true,
              "max-image-preview": "large",
              "max-snippet": -1,
            },
          },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: currentUrl,
      siteName: resolvedName,
      type: "website",
      locale: localeOg(i18n.locale),
      images: [
        ogImage === DEFAULT_OG_IMAGE.url
          ? { ...DEFAULT_OG_IMAGE, alt: resolvedName }
          : { url: ogImage, alt: resolvedName },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: [ogImage],
    },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [settings, legalSettings, i18n] = await Promise.all([
    safeSettings(),
    safeLegalSettings(),
    getI18n(),
  ]);
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const siteJsonLd = settings ? buildSiteJsonLd(withOrganizationDefaults(settings)) : null;
  const ga4 = settings?.ga4MeasurementId;
  const ga4Enabled = Boolean(ga4 && /^G-[A-Z0-9]{6,}$/i.test(ga4) && !noIndex);
  const consentVersion = legalSettings.cookieConsentVersion;
  const descriptor = localeDescriptors[i18n.locale];
  const androidMode = androidPurchaseMode();

  return (
    <html
      lang={descriptor.htmlLang}
      dir={descriptor.dir}
      className={`${inter.variable} ${cairo.variable}`}
      suppressHydrationWarning
    >
      <body>
        {/* Light or dark theme for the site and the app, before the first paint:
            the visitor's choice, otherwise the device setting. Not on /admin. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeBootScript() }} />
        {/* A privacy choice already made: the cookie banner never flashes again. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: consentBootScript(consentVersion) }} />
        {/* Applies the persisted admin-only theme before the first paint. The
            storefront never receives the attribute. */}
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var p=location.pathname;if(!/^\\/(?:[a-z]{2}\\/)?admin(?:\\/|$)/.test(p))return;var s=localStorage.getItem("es_admin_theme");var d=s==="dark"||(s!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-admin-theme",d?"dark":"light")}catch(e){}})()`,
          }}
        />
        {/* Android app only (ANDROID_APP_PURCHASE_MODE other than the default
            "in_app"): marks a tab the app opened before the first paint so
            app-only CSS can hide purchase UI. A no-op in normal browsers. */}
        {androidMode !== "in_app" ? (
          <script nonce={nonce} dangerouslySetInnerHTML={{ __html: androidAppBootScript(androidMode) }} />
        ) : null}
        {androidMode !== "in_app" ? <script nonce={nonce} dangerouslySetInnerHTML={{ __html: appBarBootScript() }} /> : null}
        {/* Second app signal: Google Play checkout. Restores app mode if the tab
            flag was lost. Returns at once in browsers without the Digital
            Goods API. */}
        {androidMode !== "in_app" ? (
          <script nonce={nonce} dangerouslySetInnerHTML={{ __html: playCheckoutCheckScript(androidMode) }} />
        ) : null}
        <I18nProvider
          locale={i18n.locale}
          dir={i18n.dir}
          dictionary={clientDictionary(i18n.dictionary)}
        >
          <a className="skip-link" href="#main">
            {i18n.t("common.skipToContent")}
          </a>
          {siteJsonLd ? (
            <script
              type="application/ld+json"
              nonce={nonce}
              dangerouslySetInnerHTML={{ __html: siteJsonLd }}
            />
          ) : null}
          {/* Android app, play_billing only: finishes Google Play purchases that were
              charged but not confirmed. Renders nothing in normal browsers. */}
          {androidMode === "play_billing" ? <PlayBillingRecovery /> : null}
          <SiteChrome header={<SiteHeader />} footer={<SiteFooter />} tabBar={<AppTabBar />}>
            {children}
          </SiteChrome>
          <Ga4Loader
            measurementId={ga4Enabled && ga4 ? ga4 : ""}
            consentVersion={consentVersion}
            nonce={nonce}
          />
          <ClarityLoader projectId={noIndex ? "" : clarityProjectId()} consentVersion={consentVersion} nonce={nonce} />
          <AnalyticsTracker consentVersion={consentVersion} />
          <ConsentManager consentVersion={consentVersion} />
          <ServiceWorkerRegistrar />
          {/* Website only: never loads in the Android app. */}
          <TrustpilotScript />
        </I18nProvider>
      </body>
    </html>
  );
}
