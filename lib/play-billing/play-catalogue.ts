import catalogue from "@/lib/play-billing/play-catalogue.json";

/**
 * The Play product IDs that exist in Google Play for the Android app (the
 * ~1,000 plans chosen by lib/play-billing/selection.ts). Written by
 * `npm run play:select`; the app shows a Google Play buy button only for
 * these. Other plans say they are not available in the app.
 */
const IDS: ReadonlySet<string> = new Set((catalogue as { productIds: string[] }).productIds);

export function isInPlayCatalogue(productId: string): boolean {
  return IDS.has(productId);
}

export function playCatalogueProductIds(): ReadonlySet<string> {
  return IDS;
}
