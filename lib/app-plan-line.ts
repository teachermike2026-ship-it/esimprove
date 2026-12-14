/**
 * The Android app's plain-words plan line, for people who have never heard of
 * an eSIM: "1000 MB of internet in Morocco for 7 days".
 */
export type AppPlanTranslate = (key: string, vars?: Record<string, string | number>) => string;

export type AppPlanKind = "data" | "daily" | "unlimited";

/**
 * The data amount for the app's plan line: GB from 1000 MB up ("1 GB", not
 * "1000 MB"), MB below. Plans store either decimal sizes (1000, 3000) or binary
 * ones (1024, 3072), so a multiple of 1024 is divided by 1024, anything else by 1000.
 */
export function appDataLabel(dataMb: number): string {
  if (dataMb < 1000) return `${dataMb} MB`;
  const gb = dataMb % 1024 === 0 ? dataMb / 1024 : dataMb / 1000;
  return `${Number(gb.toFixed(1))} GB`;
}

/** "1 day", "2 days", "7 days" in the page's language (Arabic: يوم واحد، يومين، 7 أيام، 30 يومًا). */
export function appDaysPhrase(t: AppPlanTranslate, days: number): string {
  if (days === 1) return t("appSimple.day1");
  if (days === 2) return t("appSimple.day2");
  if (days >= 3 && days <= 10) return t("appSimple.daysFew", { count: days });
  return t("appSimple.daysMany", { count: days });
}

/**
 * One sentence: data, country and days. The data amount ("1000 MB") is wrapped
 * in left-to-right isolation marks so it reads correctly inside Arabic text.
 */
export function appPlanLine(
  t: AppPlanTranslate,
  plan: { data: string; country: string; days: number; kind: AppPlanKind },
): string {
  const days = appDaysPhrase(t, plan.days);
  const data = `⁦${plan.data}⁩`;
  if (plan.kind === "unlimited") return t("appSimple.planLineUnlimited", { country: plan.country, days });
  if (plan.kind === "daily") return t("appSimple.planLineDaily", { data, country: plan.country, days });
  return t("appSimple.planLine", { data, country: plan.country, days });
}

/** What kind of plan the line describes, from its data allowance and feature list. */
export function appPlanKind(plan: { unlimited: boolean; features: readonly string[] }): AppPlanKind {
  if (plan.unlimited || plan.features.some((feature) => feature.startsWith("Unlimited daily"))) return "unlimited";
  if (plan.features.some((feature) => feature.includes("per day"))) return "daily";
  return "data";
}
