import { PlanCard } from "@/components/plan-card";
import { PlanListReveal } from "@/components/plan-list-reveal";
import type { PlanSummary } from "@/lib/catalog";
import { getI18n } from "@/lib/i18n/server";
import { PICK_LABELS, pickPlans } from "@/lib/plan-picks";

/**
 * One destination's plans: two or three clear choices first, then a button for
 * the full list. A short list, and the Android app, show every plan at once.
 */
export async function PlanChoices({ plans }: { plans: PlanSummary[] }) {
  const { t } = await getI18n();
  const picks = pickPlans(plans);
  const all = (
    <div className="grid grid-3">
      {plans.map((plan) => (
        <PlanCard key={plan.id} plan={plan} />
      ))}
    </div>
  );
  if (!picks.length) return all;
  return (
    <>
      <div className="grid grid-3 plan-picks" data-web-only="">
        {picks.map(({ kind, plan }) => (
          <PlanCard key={plan.id} plan={plan} label={t(PICK_LABELS[kind])} compact />
        ))}
      </div>
      <PlanListReveal showLabel={t("catalog.seeAllPlans", { count: plans.length })} hideLabel={t("catalog.showFewerPlans")}>
        {all}
      </PlanListReveal>
    </>
  );
}
