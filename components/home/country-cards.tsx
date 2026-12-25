import Link from "next/link";
import { CountryFlag } from "@/components/country-flag";
import { ArrowRight } from "@/components/icons";
import { getI18n } from "@/lib/i18n/server";
import { formatData, formatMoney } from "@/lib/money";

export interface HomeCountryCard {
  slug: string;
  code: string;
  name: string;
  dataMb: number;
  days: number;
  priceMinor: number;
  currency: string;
}

/** Five country cards under the search bar, with real plans and website prices. */
export async function HomeCountryCards({ cards, countryCount }: { cards: HomeCountryCard[]; countryCount: number }) {
  const { t, href } = await getI18n();
  // "190+" reads better than an exact number that changes with the catalogue.
  const rounded = Math.floor(countryCount / 10) * 10;
  const count = rounded > 0 && rounded < countryCount ? `${rounded}+` : String(countryCount);
  return (
    <div className="es-shell es-travel-plans">
      <ul>
        {cards.map((card) => (
          <li key={card.slug}>
            <Link href={href(`/destinations/${card.slug}`)}>
              <CountryFlag code={card.code} label={card.name} eager />
              <strong>{card.name}</strong>
              <small>
                {t("home.travel.planLine", { data: `\u2068${formatData(card.dataMb)}\u2069`, days: card.days })}
              </small>
              <b dir="ltr" data-app-price="">
                {formatMoney(card.priceMinor, card.currency)}
              </b>
            </Link>
          </li>
        ))}
      </ul>
      <Link className="es-travel-all" href={href("/destinations")} data-app-price="">
        {t("home.travel.seeAll", { count: `\u2068${count}\u2069` })} <ArrowRight />
      </Link>
    </div>
  );
}
