"use client";

import "./hero-plans.css";
import Link from "next/link";
import { useState } from "react";
import { CardArt } from "@/components/app-shop/store-parts";
import { useI18n } from "@/components/i18n-provider";
import { ArrowRight } from "@/components/icons";
import { APP_SHOP_SCOPES, type AppShopScope } from "@/lib/app-shop-types";
import { plansPhrase } from "@/lib/app-shop-view";
import type { HomePlanCard } from "@/lib/home-plans";
import { formatMoney } from "@/lib/money";

/**
 * Website home page: plan cards right under the search bar, with the app's
 * card picture. Each card opens its destination page, and the prices are the
 * website's own.
 */
export function HeroPlans({ cards }: { cards: HomePlanCard[] }) {
  const { t, href } = useI18n();
  const tabs = APP_SHOP_SCOPES.filter((id) => cards.some((card) => card.scope === id));
  const [scope, setScope] = useState<AppShopScope>("countries");
  const shown = tabs.includes(scope) ? scope : tabs[0];
  if (!shown) return null;
  return (
    <div className="es-hero-plans">
      <div className="es-hero-plans-head">
        <div className="es-hero-plans-tabs" role="group" aria-label={t("appShop.scopeLabel")}>
          {tabs.map((id) => (
            <button key={id} type="button" aria-pressed={id === shown} onClick={() => setScope(id)}>
              {t(`appShop.${id}`)}
            </button>
          ))}
        </div>
        <Link className="es-hero-plans-all" href={href(shown === "countries" ? "/destinations" : "/regions")}>
          {t(shown === "countries" ? "home.explorer.seeAllCountries" : "home.explorer.seeAllRegions")}
        </Link>
      </div>
      <ul key={shown} className="es-hero-plans-row">
        {cards
          .filter((card) => card.scope === shown)
          .map((card, index) => (
            <li key={card.slug}>
              <Link className="es-hero-plan" href={href(`/destinations/${card.slug}`)} prefetch={false}>
                <CardArt destination={card} eager={index < 3} />
                <span className="es-hero-plan-info">
                  <span>
                    <strong>{card.name}</strong>
                    <b data-app-price="">{t("appStore.fromPrice", { price: formatMoney(card.fromPriceMinor, "USD") })}</b>
                    <small>{plansPhrase(t, card.planCount)}</small>
                  </span>
                  <i aria-hidden="true">
                    <ArrowRight />
                  </i>
                </span>
              </Link>
            </li>
          ))}
      </ul>
    </div>
  );
}
