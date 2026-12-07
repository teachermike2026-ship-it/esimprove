/**
 * Display-only currency conversion for catalogue prices.
 *
 * Prices are stored and charged in the plan currency (USD). A visitor may pick
 * another currency to *see* approximate prices; checkout always charges the
 * stored amount in the plan currency and says so. These rates are fixed
 * reference values, not a live feed: the owner should review them (see
 * DISPLAY_RATES_AS_OF) or replace them with a rates source.
 */
import { currencyDecimals, formatMoney } from "@/lib/money";

export const DISPLAY_CURRENCIES = ["USD", "EUR", "MAD", "VND"] as const;
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

export const DISPLAY_CURRENCY_COOKIE = "esimprove_currency";
export const DISPLAY_CURRENCY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Units of each currency per 1 USD. Reference values; review before relying on them. */
export const DISPLAY_RATES_PER_USD: Record<DisplayCurrency, number> = {
  USD: 1,
  EUR: 0.86,
  MAD: 9.2,
  VND: 26_300,
};
export const DISPLAY_RATES_AS_OF = "2026-12-07";

/** Charge currency of every plan today. */
export const CHARGE_CURRENCY = "USD";

const EXTRA_DECIMALS: Record<string, number> = { VND: 0, MAD: 2 };

function decimalsFor(currency: string): number {
  return EXTRA_DECIMALS[currency] ?? currencyDecimals(currency);
}

export function parseDisplayCurrency(value: string | undefined | null): DisplayCurrency {
  const code = (value ?? "").trim().toUpperCase();
  return (DISPLAY_CURRENCIES as readonly string[]).includes(code) ? (code as DisplayCurrency) : "USD";
}

/**
 * Converts an amount in minor units of `from` (USD) into minor units of the
 * display currency. Returns null when the source currency has no rate.
 */
export function convertMinor(amountMinor: number, from: string, to: DisplayCurrency): number | null {
  const source = from.toUpperCase();
  if (source === to) return amountMinor;
  const fromRate = DISPLAY_RATES_PER_USD[source as DisplayCurrency];
  if (!fromRate) return null;
  const major = amountMinor / 10 ** decimalsFor(source) / fromRate;
  const converted = major * DISPLAY_RATES_PER_USD[to];
  return Math.round(converted * 10 ** decimalsFor(to));
}

export interface DisplayPrice {
  /** Text to show, e.g. "$4.09" or "≈ €3.52". */
  text: string;
  /** The charged amount, e.g. "$4.09", for "charged in USD" notes. */
  charged: string;
  /** True when `text` is an approximate conversion. */
  approximate: boolean;
}

function formatIn(amountMinor: number, currency: string, locale: string): string {
  const decimals = decimalsFor(currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amountMinor / 10 ** decimals);
}

export function displayPrice(
  amountMinor: number,
  currency: string,
  display: DisplayCurrency,
  locale = "en-US",
): DisplayPrice {
  const charged = formatMoney(amountMinor, currency);
  const converted = convertMinor(amountMinor, currency, display);
  if (converted === null || display === currency.toUpperCase()) {
    return { text: charged, charged, approximate: false };
  }
  return { text: `≈ ${formatIn(converted, display, locale)}`, charged, approximate: true };
}
