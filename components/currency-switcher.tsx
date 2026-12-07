"use client";

import { useI18n } from "@/components/i18n-provider";
import {
  DISPLAY_CURRENCIES,
  DISPLAY_CURRENCY_COOKIE,
  DISPLAY_CURRENCY_COOKIE_MAX_AGE,
  type DisplayCurrency,
} from "@/lib/display-currency";

/**
 * Display-currency picker. Stores the choice in a first-party preference
 * cookie and reloads, so server-rendered prices are shown converted. Checkout
 * always charges USD.
 */
export function CurrencySwitcher({ current, variant = "header" }: { current: DisplayCurrency; variant?: "header" | "mobile" }) {
  const { t } = useI18n();
  return (
    <label className={`currency-switcher currency-switcher-${variant}`}>
      <span className="visually-hidden">{t("currency.aria")}</span>
      <select
        value={current}
        aria-label={t("currency.aria")}
        onChange={(event) => {
          const value = event.target.value as DisplayCurrency;
          const secure = window.location.protocol === "https:" ? "; Secure" : "";
          document.cookie = `${DISPLAY_CURRENCY_COOKIE}=${value}; Path=/; Max-Age=${DISPLAY_CURRENCY_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
          window.location.reload();
        }}
      >
        {DISPLAY_CURRENCIES.map((code) => (
          <option key={code} value={code}>
            {code}
          </option>
        ))}
      </select>
    </label>
  );
}
