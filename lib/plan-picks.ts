/**
 * Up to three clear choices for one destination, taken from its published
 * plans: the cheapest plan that suits a short trip, a longer trip and heavy use.
 * Daily and unlimited plans are left to the full list.
 */
import { isUnlimitedData } from "@/lib/money";
import { isDailyPlan } from "@/lib/plan-traits";

export type PlanPickKind = "short" | "longer" | "lots";

/** The translation key of each pick's label. */
export const PICK_LABELS = {
  short: "catalog.pickShort",
  longer: "catalog.pickLonger",
  lots: "catalog.pickLots",
} as const satisfies Record<PlanPickKind, string>;

interface PickablePlan {
  id: string;
  name?: string;
  features: readonly string[];
  dataMb: number;
  validityDays: number;
  priceMinor: number;
}

/** Below this many plans the whole list is short enough to show at once. */
export const PLAN_PICKS_MIN_PLANS = 7;

const RULES: ReadonlyArray<{ kind: PlanPickKind; minGb: number; minDays: number }> = [
  { kind: "short", minGb: 1, minDays: 7 },
  { kind: "longer", minGb: 5, minDays: 15 },
  { kind: "lots", minGb: 20, minDays: 30 },
];

export function pickPlans<T extends PickablePlan>(
  plans: readonly T[],
  minPlans = PLAN_PICKS_MIN_PLANS,
): Array<{ kind: PlanPickKind; plan: T }> {
  if (plans.length < minPlans) return [];
  const candidates = plans
    .filter((plan) => !isDailyPlan(plan) && !isUnlimitedData(plan.dataMb))
    // Same price: more data, then more days, then the plain plan before a special edition.
    .sort(
      (a, b) =>
        a.priceMinor - b.priceMinor ||
        b.dataMb - a.dataMb ||
        b.validityDays - a.validityDays ||
        (a.name ?? "").length - (b.name ?? "").length,
    );
  const picks: Array<{ kind: PlanPickKind; plan: T }> = [];
  for (const rule of RULES) {
    const plan = candidates.find((item) => item.dataMb >= rule.minGb * 1000 && item.validityDays >= rule.minDays);
    if (!plan) continue;
    // One plan for two needs keeps the bigger one: 5 GB for 30 days is a "longer trip".
    const same = picks.find((pick) => pick.plan.id === plan.id);
    if (same) same.kind = rule.kind;
    else picks.push({ kind: rule.kind, plan });
  }
  return picks.length >= 2 ? picks : [];
}
