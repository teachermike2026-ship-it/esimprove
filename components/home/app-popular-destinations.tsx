"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { isAndroidAppSession } from "@/components/android-app-context";
import { CountryFlag } from "@/components/country-flag";
import { ArrowRight } from "@/components/icons";
import { useI18n } from "@/components/i18n-provider";
import { formatPlayPrice } from "@/components/play-billing-buy";
import { cheapestPlayPrice, fetchPlayPrices, playPricesAvailable } from "@/lib/play-billing/client-prices";

export interface AppPopularDestination {
  code: string;
  slug: string;
  name: string;
  /** This country's products in the Google Play list. */
  productIds: string[];
}

const noSubscription = () => () => {};

/**
 * Android app home only: the most visited countries sold in the app, each with
 * "from <cheapest Google Play price>". Renders nothing on the server and in a
 * normal browser, so the website home page is unchanged. Prices come from
 * Google Play only; until they arrive (or if Google Play gives none) the
 * cards show without a price, never the website's price.
 */
export function AppPopularDestinations({ destinations }: { destinations: AppPopularDestination[] }) {
  const { t, href, locale } = useI18n();
  const inApp = useSyncExternalStore(noSubscription, isAndroidAppSession, () => false);
  const [prices, setPrices] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!inApp || !playPricesAvailable()) return;
    let cancelled = false;
    void (async () => {
      // Country by country, in ranking order, so the first cards fill in first.
      for (const destination of destinations) {
        try {
          const found = await fetchPlayPrices(destination.productIds);
          const cheapest = cheapestPlayPrice(found.values());
          if (cancelled) return;
          if (cheapest) setPrices((current) => ({ ...current, [destination.code]: formatPlayPrice(cheapest, locale) }));
        } catch {
          // Google Play refused or is unavailable: the cards stay without a price.
          return;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inApp, destinations, locale]);

  if (!inApp || destinations.length === 0) return null;
  return (
    <section className="es-app-popular" aria-labelledby="app-popular-title" data-app-popular="">
      <h2 id="app-popular-title" className="es-app-popular-title">
        {t("appHome.popularTitle")}
      </h2>
      <ul className="es-app-popular-list">
        {destinations.map((destination) => (
          <li key={destination.code}>
            <Link className="es-app-popular-card" href={href(`/destinations/${destination.slug}`)}>
              <CountryFlag code={destination.code} eager />
              <span className="es-app-popular-name">{destination.name}</span>
              {prices[destination.code] ? (
                <span className="es-app-popular-price">
                  {/* The price is kept left to right inside the sentence (Arabic). */}
                  {t("appHome.fromPrice", { price: `\u2066${prices[destination.code]}\u2069` })}
                </span>
              ) : null}
              <ArrowRight className="es-app-popular-chevron" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      <Link className="es-app-popular-all" href={href("/destinations")}>
        {t("appHome.viewAll")} <ArrowRight className="inline-icon" aria-hidden="true" />
      </Link>
    </section>
  );
}
