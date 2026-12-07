/**
 * Customer-facing destination names, derived from supplier names.
 *
 * Supplier names are not consistent: "Aland Islands" lacks the diacritic the
 * rest of the site uses ("Åland Islands"), and bundle names carry a number
 * that does not match the coverage we list ("Global139" covers 127 countries,
 * "Global (120+ areas)" covers 117). The storefront therefore shows:
 * - single countries: the standard English name when the supplier's spelling
 *   only differs by accents or case (other names are kept as supplied);
 * - multi-country bundles whose supplier name contains a count: the area name
 *   followed by the real number of countries in the published coverage list.
 * Names without a count ("Ireland & UK", "China (mainland HK Macao)") are kept.
 */

const ISO_COUNTRY = /^[A-Z]{2}$/;

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function comparable(value: string): string {
  return stripAccents(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

let englishRegions: Intl.DisplayNames | null | undefined;

function englishRegionName(code: string): string | null {
  if (englishRegions === undefined) {
    try {
      englishRegions = new Intl.DisplayNames(["en"], { type: "region" });
    } catch {
      englishRegions = null;
    }
  }
  const name = englishRegions?.of(code);
  return name && name !== code ? name : null;
}

/** Standard spelling for a single country, keeping supplier names that differ by more than accents. */
export function canonicalCountryName(countryCode: string, supplierName: string): string {
  const code = countryCode.trim().toUpperCase();
  if (!ISO_COUNTRY.test(code)) return supplierName;
  const standard = englishRegionName(code);
  if (!standard) return supplierName;
  return comparable(standard) === comparable(supplierName) ? standard : supplierName;
}

/** "Europe (31 areas)", "Global139", "Asia-20", "AUKUS(3 countries)" → area without its count. */
const COUNTED_NAME =
  /^(?<area>.*?[^\s(\-\d])\s*(?:\(\s*\d+\+?\s*(?:areas?|countries|country)\s*\)|-\s*\d+|\d+)(?<rest>\s*&\s*.+)?$/i;

/** "Global (127 countries)" for a bundle whose supplier name contains a count; other names unchanged. */
export function canonicalBundleName(supplierName: string, coverageCount: number): string {
  const name = supplierName.trim().replace(/\s+/g, " ");
  if (!Number.isInteger(coverageCount) || coverageCount < 2) return name;
  const match = COUNTED_NAME.exec(name);
  if (!match?.groups) return name;
  const area = match.groups.area.trim();
  const rest = match.groups.rest?.trim();
  return `${area}${rest ? ` ${rest}` : ""} (${coverageCount} countries)`;
}

/** Display name for any destination: a country code or a bundle code with its coverage. */
export function canonicalDestinationName(countryCode: string, supplierName: string, coverage?: readonly string[]): string {
  if (ISO_COUNTRY.test(countryCode.trim().toUpperCase())) return canonicalCountryName(countryCode, supplierName);
  return canonicalBundleName(supplierName, coverage?.length ?? 0);
}

/**
 * Replaces the supplier's spelling inside a supplier-generated sentence
 * ("eSIM data plans for Aland Islands.") and fixes bundle counts
 * ("One eSIM for 139 countries.").
 */
export function canonicalDestinationSummary(
  summary: string,
  supplierName: string,
  displayName: string,
  coverage?: readonly string[],
): string {
  let text = summary;
  if (supplierName && displayName !== supplierName && text.includes(supplierName)) {
    text = text.split(supplierName).join(displayName);
  }
  const count = coverage?.length ?? 0;
  if (count > 1) text = text.replace(/^One eSIM for \d+ countries\./, `One eSIM for ${count} countries.`);
  return text;
}
