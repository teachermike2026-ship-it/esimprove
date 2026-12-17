import type { Locale } from "@/lib/i18n/config";

/** Trustpilot Review Collector (TrustBox). Website only, never in the Android app. */
export const TRUSTPILOT_WIDGET_ORIGIN = "https://widget.trustpilot.com";
export const TRUSTPILOT_SCRIPT_SRC = `${TRUSTPILOT_WIDGET_ORIGIN}/bootstrap/v5/tp.widget.bootstrap.min.js`;
export const TRUSTPILOT_SCRIPT_ID = "trustpilot-bootstrap";
export const TRUSTPILOT_REVIEW_URL = "https://www.trustpilot.com/review/esimprove.com";
export const TRUSTPILOT_TEMPLATE_ID = "56278e9abfbbba0bdcd568bc";
export const TRUSTPILOT_BUSINESS_UNIT_ID = "6b2368f8ae9b32f32eae590f";
export const TRUSTPILOT_HEIGHT_PX = 52;

/** The widget has no Arabic (checked in Trustpilot's own widget code, 17 Dec 2026): English there. */
const TRUSTPILOT_LOCALES: Record<Locale, string> = {
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  ar: "en-US",
};

export function trustpilotLocale(locale: Locale): string {
  return TRUSTPILOT_LOCALES[locale];
}

/**
 * True for the widget's "impression" message. Trustpilot's script answers it by
 * sending the full page address and the previous page's address to Trustpilot.
 * Ours can hold a private order or password-reset token, so the message is
 * dropped. The widget itself does not need the answer.
 */
export function isTrustpilotImpression(origin: string, data: unknown): boolean {
  if (origin !== TRUSTPILOT_WIDGET_ORIGIN) return false;
  try {
    const message = typeof data === "string" ? JSON.parse(data) : data;
    return (message as { command?: unknown } | null)?.command === "impression";
  } catch {
    return false;
  }
}
