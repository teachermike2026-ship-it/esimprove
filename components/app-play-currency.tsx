"use client";

import { useSyncExternalStore } from "react";
import { knownPlayCurrency } from "@/lib/play-billing/client-prices";

const never = () => () => undefined;

/** "MAD" as "Moroccan Dirham (MAD)" in the visitor's language; the code alone if unknown. */
export function currencyLabel(code: string, locale: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type: "currency" }).of(code);
    return name && name !== code ? `${name} (${code})` : code;
  } catch {
    return code;
  }
}

/**
 * Android app, Profile: the currency Google Play really uses for this person,
 * taken from the prices the Store already got. Before any price is known it
 * shows `unknown`. Google Play decides the currency, so it cannot be changed here.
 */
export function AppPlayCurrency({ unknown, locale }: { unknown: string; locale: string }) {
  const code = useSyncExternalStore(never, knownPlayCurrency, () => null);
  return <span>{code ? currencyLabel(code, locale) : unknown}</span>;
}
