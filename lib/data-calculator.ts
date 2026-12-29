import type { PlanSummary } from "@/lib/catalog";
import { isDaily } from "@/lib/destination-facts";
import { isUnlimitedData } from "@/lib/money";

/*
 * Travel data calculator (/data-calculator).
 *
 * The daily figures and the margin are the ones published in the guide "How
 * Much Mobile Data Do You Need When Travelling?" (lib/editorial/articles/
 * how-much-data.ts). Video: about 1 GB per hour in standard definition
 * (Netflix Help Center). Change them in both places.
 */
export const DAILY_GB = { light: 0.2, medium: 0.5, heavy: 1.5 } as const;
export type UsageLevel = keyof typeof DAILY_GB;
export const VIDEO_GB_PER_HOUR = 1;
export const VIDEO_HOURS = [0, 0.5, 1, 2, 3] as const;
export const MARGIN = 0.25;
export const MAX_DAYS = 90;
/** Highest daily roaming price accepted, in US dollars. */
export const MAX_ROAMING = 1000;

export interface CalculatorInput {
  destination: string;
  days: number;
  usage: UsageLevel;
  video: number;
  /** What the visitor's own operator charges per day abroad, in cents. */
  roamingMinor: number | null;
}

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

export function parseCalculatorInput(params: Params): CalculatorInput {
  const days = Number.parseInt(one(params.days), 10);
  const usage = one(params.usage);
  const video = Number(one(params.video));
  const roamingText = one(params.roaming).replace(",", ".");
  const roaming = roamingText ? Number(roamingText) : NaN;
  return {
    destination: one(params.to),
    days: Number.isFinite(days) ? Math.min(MAX_DAYS, Math.max(1, days)) : 7,
    usage: Object.hasOwn(DAILY_GB, usage) ? (usage as UsageLevel) : "medium",
    video: (VIDEO_HOURS as readonly number[]).includes(video) ? video : 0,
    roamingMinor: roaming > 0 && roaming <= MAX_ROAMING ? Math.round(roaming * 100) : null,
  };
}

export interface DataEstimate {
  perDayMb: number;
  /** For the whole trip, margin included, rounded up to half a GB. */
  totalMb: number;
}

export function estimateData({ days, usage, video }: Pick<CalculatorInput, "days" | "usage" | "video">): DataEstimate {
  const perDayGb = (DAILY_GB[usage] + video * VIDEO_GB_PER_HOUR) * (1 + MARGIN);
  return {
    perDayMb: Math.ceil(perDayGb * 1024),
    // The small amount removed keeps 0.1 + 0.2 style noise from adding half a GB.
    totalMb: Math.ceil(perDayGb * days * 2 - 1e-9) * 512,
  };
}

/** Published plans that last the whole trip and hold enough data, cheapest first, one of each size and length. */
export function plansThatFit(plans: PlanSummary[], estimate: DataEstimate, days: number, limit = 3): PlanSummary[] {
  const seen = new Set<string>();
  return plans
    .filter((plan) => {
      if (plan.status !== "published" || plan.validityDays < days) return false;
      if (isUnlimitedData(plan.dataMb)) return true;
      // The allowance of a daily plan is for one day, not for the trip.
      return plan.dataMb >= (isDaily(plan) ? estimate.perDayMb : estimate.totalMb);
    })
    .sort((a, b) => a.priceMinor - b.priceMinor || b.dataMb - a.dataMb)
    .filter((plan) => {
      // Two plans that read the same on the card are no choice for a visitor.
      const kind = `${plan.dataMb}/${plan.validityDays}/${isDaily(plan)}`;
      return !seen.has(kind) && Boolean(seen.add(kind));
    })
    .slice(0, limit);
}
