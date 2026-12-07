import { cache } from "react";
import { cookies } from "next/headers";
import {
  DISPLAY_CURRENCY_COOKIE,
  displayPrice,
  parseDisplayCurrency,
  type DisplayCurrency,
} from "@/lib/display-currency";

/** The visitor's chosen display currency (USD unless they picked another). */
export const getDisplayCurrency = cache(async (): Promise<DisplayCurrency> => {
  try {
    return parseDisplayCurrency((await cookies()).get(DISPLAY_CURRENCY_COOKIE)?.value);
  } catch {
    return "USD";
  }
});

export interface PriceFormatter {
  currency: DisplayCurrency;
  /** Display text for a catalogue price ("$4.09" or "≈ €3.52"). */
  price: (amountMinor: number, currency?: string) => string;
  /** True when prices are shown converted. */
  converted: boolean;
}

export async function getPriceFormatter(): Promise<PriceFormatter> {
  const currency = await getDisplayCurrency();
  return {
    currency,
    converted: currency !== "USD",
    price: (amountMinor, from = "USD") => displayPrice(amountMinor, from, currency).text,
  };
}
