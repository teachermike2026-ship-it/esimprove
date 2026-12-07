"use client";

import { useId, useState } from "react";
import { useI18n } from "@/components/i18n-provider";

/** Typical mobile data use per day, in MB. Estimates, stated as such on the page. */
export const USAGE_MB_PER_DAY = { light: 150, medium: 500, heavy: 1500 } as const;
export type UsageLevel = keyof typeof USAGE_MB_PER_DAY;

export function estimateGb(days: number, usage: UsageLevel): number {
  const safeDays = Math.min(Math.max(Math.round(days), 1), 365);
  return Math.max(1, Math.ceil((safeDays * USAGE_MB_PER_DAY[usage]) / 1024));
}

/**
 * "How many GB do I need?" A small estimate from trip length and usage.
 * With `onApply`, the result button filters the plan list on the same page;
 * otherwise it links to `plansPath` filtered to plans with that much data.
 */
export function DataCalculator({
  onApply,
  plansPath,
  compact = false,
}: {
  onApply?: (gb: number) => void;
  /** Localized plans listing path, e.g. "/fr/plans". */
  plansPath?: string;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const id = useId();
  const [days, setDays] = useState(7);
  const [usage, setUsage] = useState<UsageLevel>("medium");
  const gb = estimateGb(days, usage);
  const levels: UsageLevel[] = ["light", "medium", "heavy"];
  const dayLabel = days === 1 ? t("unit.day", { count: 1 }) : t("unit.days", { count: days });

  return (
    <section className={`card data-calc${compact ? " data-calc-compact" : ""}`} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("calc.title")}</h2>
      <p className="muted small">{t("calc.body")}</p>
      <div className="data-calc-row">
        <label htmlFor={`${id}-days`}>{t("calc.days")}</label>
        <div className="data-calc-days">
          <input
            id={`${id}-days`}
            type="range"
            min={1}
            max={30}
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          />
          <output htmlFor={`${id}-days`}>{dayLabel}</output>
        </div>
      </div>
      <fieldset className="data-calc-row">
        <legend>{t("calc.usage")}</legend>
        <div className="data-calc-usage">
          {levels.map((level) => (
            <label key={level} className={`chip-option${usage === level ? " is-selected" : ""}`}>
              <input
                type="radio"
                name={`${id}-usage`}
                value={level}
                checked={usage === level}
                onChange={() => setUsage(level)}
              />
              <span>{t(`calc.${level}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="data-calc-result" aria-live="polite">
        <strong dir="ltr">{t("calc.result", { gb })}</strong>{" "}
        <span>{t("calc.resultFor", { days: dayLabel })}</span>
      </div>
      <p className="muted small">{t("calc.note", { perDay: USAGE_MB_PER_DAY[usage] })}</p>
      {onApply ? (
        <button type="button" className="button button-secondary button-wide" onClick={() => onApply(gb)}>
          {t("calc.showPlans", { gb })}
        </button>
      ) : plansPath ? (
        <a className="button button-secondary button-wide" href={`${plansPath}?minDataMb=${gb * 1024}&sort=price_asc`}>
          {t("calc.showPlans", { gb })}
        </a>
      ) : null}
    </section>
  );
}
