/**
 * What a plan includes, stated only from catalog data. Anything the supplier
 * does not state is returned as "unknown" so the page can say so; nothing is
 * assumed.
 */
import type { PlanSummary } from "@/lib/catalog";
import { isUnlimitedData, pricePerGbMinor } from "@/lib/money";

export type IncludeStatus = "yes" | "no" | "unknown";

export interface PlanIncludes {
  /** Network generations, e.g. "4G/5G"; null when not stated. */
  speed: string | null;
  /** Hotspot / tethering: the supplier publishes no per-plan rule. */
  hotspot: IncludeStatus;
  /** Phone number, calls and SMS. */
  callsSms: IncludeStatus;
  /** Top-ups are not sold on ESIMPROVE (true for every plan today). */
  topUp: "not_offered";
  /** Daily allowance plans ("2 GB per day"). */
  daily: boolean;
}

function speedFromFeatures(features: readonly string[]): string | null {
  for (const feature of features) {
    const match = /^Network:\s*(.+)$/i.exec(feature.trim());
    if (match?.[1]) return match[1].trim().slice(0, 40);
  }
  return null;
}

export function isDailyPlan(plan: Pick<PlanSummary, "features" | "supplierFacts">): boolean {
  const type = plan.supplierFacts?.dataType;
  if (type === 2 || type === 3 || type === 4) return true;
  return plan.features.some((feature) => /per day|daily/i.test(feature));
}

export function planIncludes(plan: Pick<PlanSummary, "features" | "supplierFacts">): PlanIncludes {
  const dataOnly =
    plan.supplierFacts?.smsStatus === 0 || plan.features.some((feature) => /data only/i.test(feature));
  return {
    speed: plan.supplierFacts?.speed ?? speedFromFeatures(plan.features),
    hotspot: "unknown",
    callsSms: dataOnly ? "no" : "unknown",
    topUp: "not_offered",
    daily: isDailyPlan(plan),
  };
}

/**
 * The one plan per destination labelled "Best value": the lowest price per GB
 * among total-data plans of at least 1 GB that last 7 days or more (a trip
 * length), falling back to any total-data plan of 1 GB or more. Daily and
 * unlimited plans have no comparable per-GB price, so they are never picked.
 */
export function bestValuePlanId(
  plans: ReadonlyArray<Pick<PlanSummary, "id" | "priceMinor" | "dataMb" | "validityDays" | "features" | "supplierFacts">>,
): string | null {
  const candidates = plans.filter(
    (plan) => plan.dataMb >= 1024 && !isUnlimitedData(plan.dataMb) && !isDailyPlan(plan),
  );
  const tripLength = candidates.filter((plan) => plan.validityDays >= 7);
  const pool = tripLength.length > 0 ? tripLength : candidates;
  let best: (typeof pool)[number] | null = null;
  let bestPerGb = Infinity;
  for (const plan of pool) {
    const perGb = pricePerGbMinor(plan.priceMinor, plan.dataMb);
    if (perGb === null) continue;
    if (perGb < bestPerGb || (perGb === bestPerGb && best && plan.priceMinor < best.priceMinor)) {
      best = plan;
      bestPerGb = perGb;
    }
  }
  return best?.id ?? null;
}
