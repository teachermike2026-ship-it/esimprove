/**
 * What makes two plans with the same data, days and price different: a daily
 * allowance, the speed after it, the network edition. The supplier writes these
 * in the plan's name and features; the cards show them as short labels.
 */
import type { TranslationKey } from "@/lib/i18n/dictionaries";

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

interface PlanText {
  name: string;
  destinationName: string;
  features: readonly string[];
}

/** The allowance renews every day ("1 GB per day, then reduced speed (512 Kbps)"). */
export function isDailyPlan(plan: Pick<PlanText, "features">): boolean {
  return plan.features.some((feature) => /^\S+ \S+ per day/i.test(feature));
}

/** "1 GB", or "1 GB per day" for a daily allowance (the amount stays left to right inside Arabic text). */
export function planDataLabel(t: Translate, plan: Pick<PlanText, "features">, data: string): string {
  return isDailyPlan(plan) ? t("catalog.dataPerDay", { data: `\u2066${data}\u2069` }) : data;
}

/** Short labels for a plan card, in reading order; empty for a plain plan. */
export function planTags(t: Translate, plan: PlanText): string[] {
  const tags: string[] = [];
  for (const feature of plan.features) {
    const slower = /per day, then reduced speed(?: \(([\d.]+)\s*([KMG])bps\))?/i.exec(feature);
    if (slower) {
      tags.push(
        slower[1]
          ? t("catalog.tagSlowAfter", { speed: `${slower[1]} ${slower[2]!.toUpperCase()}bps` })
          : t("catalog.tagSlower"),
      );
    } else if (/per day, then service pauses/i.test(feature)) {
      tags.push(t("catalog.tagPauses"));
    }
  }

  // The destination's own name can hold brackets ("Europe (35 areas)"): leave it out.
  const rest = plan.name.startsWith(plan.destinationName) ? plan.name.slice(plan.destinationName.length) : plan.name;
  const limit = /Unlimited-(\d+)\s*Mbps/i.exec(rest);
  if (limit) tags.push(t("catalog.tagUpTo", { speed: `${limit[1]} Mbps` }));
  if (/No-Throttling/i.test(rest)) tags.push(t("catalog.tagNoThrottling"));
  if (/\bPremium\b/i.test(rest)) tags.push(t("catalog.tagPremium"));
  const edition = /\(([^()]+)\)\s*$/.exec(rest)?.[1]?.trim();
  if (edition) {
    if (/^USIP/i.test(edition)) tags.push(t("catalog.tagUsIp"));
    else if (/^nonhkip$/i.test(edition)) tags.push(t("catalog.tagNonHkIp"));
    else if (/^(IIJ|KDDI)$/i.test(edition)) tags.push(t("catalog.tagNetwork", { network: edition.toUpperCase() }));
    else tags.push(edition);
  }
  return tags;
}
