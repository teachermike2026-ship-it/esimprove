import type { PhonePackage, PhonePlan, PhoneShowcaseProps } from "@/components/home/phone-showcase";
import type { DestinationSummary, PlanSummary, RegionSummary } from "@/lib/catalog";
import { isCountryCode, isGlobalCode } from "@/lib/flags";
import { localizedCountryName, type Locale } from "@/lib/i18n/config";

/** One home page country with its plans. */
export interface HomePick {
  destination: DestinationSummary;
  plans: PlanSummary[];
}

const toPhonePlan = (plan: PlanSummary): PhonePlan => ({
  slug: plan.slug,
  name: plan.name,
  dataMb: plan.dataMb,
  validityDays: plan.validityDays,
  priceMinor: plan.priceMinor,
  currency: plan.currency,
});

const cheapest = (plans: PlanSummary[]) => [...plans].sort((a, b) => a.priceMinor - b.priceMinor)[0];

/** Up to six plans with different data amounts, for trips of a week or more when there are enough. */
function detailPlans(plans: PlanSummary[]): PhonePlan[] {
  const week = plans.filter((plan) => plan.validityDays >= 7);
  const byData = new Map<number, PlanSummary>();
  for (const plan of [...(week.length >= 4 ? week : plans)].sort((a, b) => a.dataMb - b.dataMb || a.priceMinor - b.priceMinor)) {
    if (!byData.has(plan.dataMb)) byData.set(plan.dataMb, plan);
  }
  return [...byData.values()].slice(0, 6).map(toPhonePlan);
}

/**
 * What the two phones under the payment logos show: the same countries as the
 * cards above them, with real plans and prices from the catalogue.
 */
export function homePhones({
  picks: allPicks,
  destinations,
  regions,
  locale,
  t,
}: {
  picks: HomePick[];
  destinations: DestinationSummary[];
  regions: RegionSummary[];
  locale: Locale;
  t: (key: string) => string;
}): PhoneShowcaseProps | null {
  const picks = allPicks.filter((pick) => pick.plans.length > 0);
  if (picks.length === 0) return null;

  const toPackage = (destination: DestinationSummary): PhonePackage => ({
    slug: destination.slug,
    name: localizedCountryName(destination.countryCode, locale, destination.name),
    countryCode: destination.countryCode,
    coverage: destination.coverage ?? [],
    planCount: destination.planCount,
    fromPriceMinor: destination.fromPriceMinor,
  });

  const multiCountry = destinations
    .filter((destination) => !isCountryCode(destination.countryCode))
    .sort((a, b) => (b.coverage?.length ?? 0) - (a.coverage?.length ?? 0));
  const regional = new Map<string, DestinationSummary>();
  for (const destination of multiCountry) {
    if (!isGlobalCode(destination.countryCode) && !regional.has(destination.regionSlug)) {
      regional.set(destination.regionSlug, destination);
    }
  }
  const worldwide = multiCountry.filter((destination) => isGlobalCode(destination.countryCode)).slice(0, 1);

  const covering = (code: string) =>
    multiCountry
      .filter((destination) => destination.coverage?.includes(code))
      .sort((a, b) => (a.fromPriceMinor ?? Infinity) - (b.fromPriceMinor ?? Infinity));

  const detail = picks[0];
  const searched = (picks[1] ?? picks[0]).destination;
  const searchedPackage = toPackage(searched);
  const featured = picks[2] ?? picks[0];
  const featuredPlans = [...featured.plans].sort((a, b) => a.priceMinor - b.priceMinor);
  const featuredPlan =
    featuredPlans.find((plan) => plan.dataMb >= 1000 && plan.validityDays >= 7) ?? featuredPlans[0];

  return {
    destinations: picks.slice(0, 4).map(({ destination, plans }) => {
      const { name: planName, ...plan } = toPhonePlan(cheapest(plans));
      return {
        ...plan,
        planName,
        slug: destination.slug,
        name: localizedCountryName(destination.countryCode, locale, destination.name),
        countryCode: destination.countryCode,
      };
    }),
    regions: regions.map((region) => ({
      slug: region.slug,
      name: t(`region.${region.slug}`),
      destinationCount: region.destinationCount,
      planCount: region.planCount,
      fromPriceMinor: region.fromPriceMinor,
    })),
    packages: [...[...regional.values()].slice(0, 5 - worldwide.length), ...worldwide].map(toPackage),
    detail: { ...toPackage(detail.destination), plans: detailPlans(detail.plans) },
    search: {
      query: searchedPackage.name.slice(0, 5),
      results: [searchedPackage, ...covering(searched.countryCode).slice(0, 4).map(toPackage)],
    },
    featured: {
      ...toPackage(featured.destination),
      plan: toPhonePlan(featuredPlan),
      more: featuredPlans
        .filter((plan) => plan.dataMb > featuredPlan.dataMb && plan.validityDays >= featuredPlan.validityDays)
        .filter((plan, index, list) => list.findIndex((other) => other.dataMb === plan.dataMb) === index)
        .slice(0, 2)
        .map(toPhonePlan),
    },
    destinationCount: destinations.length,
    regionCount: regions.length,
    planCount: regions.reduce((total, region) => total + region.planCount, 0),
  };
}
