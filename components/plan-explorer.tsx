"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { addToCartAction } from "@/app/actions/cart";
import { useI18n } from "@/components/i18n-provider";
import { DataCalculator } from "@/components/data-calculator";

export interface ExplorerPlan {
  id: string;
  slug: string;
  dataMb: number;
  dataLabel: string;
  validityDays: number;
  priceMinor: number;
  /** Display price (may be an approximate conversion). */
  priceText: string;
  /** Price per GB in minor units of the charge currency; null for daily / unlimited plans. */
  perGbMinor: number | null;
  perGbText: string | null;
  daily: boolean;
  unlimited: boolean;
  bestValue: boolean;
  demo: boolean;
}

type SortKey = "cheapest" | "data" | "validity" | "value";

const DATA_STEPS = [1, 3, 5, 10, 20];
const DAY_STEPS = [7, 15, 30];

function sortPlans(plans: ExplorerPlan[], sort: SortKey): ExplorerPlan[] {
  const sorted = [...plans];
  const byPrice = (a: ExplorerPlan, b: ExplorerPlan) => a.priceMinor - b.priceMinor;
  switch (sort) {
    case "data":
      // Unlimited first, then by allowance; daily plans count by daily allowance × days.
      return sorted.sort((a, b) => {
        const total = (plan: ExplorerPlan) =>
          plan.unlimited ? Infinity : plan.daily ? plan.dataMb * plan.validityDays : plan.dataMb;
        return total(b) - total(a) || byPrice(a, b);
      });
    case "validity":
      return sorted.sort((a, b) => b.validityDays - a.validityDays || byPrice(a, b));
    case "value":
      return sorted.sort((a, b) => {
        if (a.perGbMinor === null && b.perGbMinor === null) return byPrice(a, b);
        if (a.perGbMinor === null) return 1;
        if (b.perGbMinor === null) return -1;
        return a.perGbMinor - b.perGbMinor || byPrice(a, b);
      });
    default:
      return sorted.sort((a, b) => byPrice(a, b) || a.validityDays - b.validityDays);
  }
}

/** Effective data for the "minimum data" filter: daily plans count their whole-trip total. */
function totalMb(plan: ExplorerPlan): number {
  if (plan.unlimited) return Number.POSITIVE_INFINITY;
  return plan.daily ? plan.dataMb * plan.validityDays : plan.dataMb;
}

/**
 * Every plan of a destination as one sortable, filterable comparison table
 * (cards on small screens), with a GB calculator that applies its estimate as
 * the data filter.
 */
export function PlanExplorer({
  plans,
  country,
  initialMinGb = 0,
}: {
  plans: ExplorerPlan[];
  country: string;
  initialMinGb?: number;
}) {
  const { t, href } = useI18n();
  const [sort, setSort] = useState<SortKey>("cheapest");
  const [minGb, setMinGb] = useState(initialMinGb);
  const [minDays, setMinDays] = useState(0);

  const shown = useMemo(() => {
    const filtered = plans.filter(
      (plan) => totalMb(plan) >= minGb * 1024 && plan.validityDays >= minDays,
    );
    return sortPlans(filtered, sort);
  }, [plans, sort, minGb, minDays]);

  const dayLabel = (count: number) => (count === 1 ? t("unit.day", { count }) : t("unit.days", { count }));
  const dataSteps = DATA_STEPS.includes(minGb) || minGb === 0 ? DATA_STEPS : [...DATA_STEPS, minGb].sort((a, b) => a - b);
  const sorts: Array<[SortKey, string]> = [
    ["cheapest", t("explorer.sortCheapest")],
    ["data", t("explorer.sortData")],
    ["validity", t("explorer.sortValidity")],
    ["value", t("explorer.sortValue")],
  ];

  const applyEstimate = (gb: number) => {
    setMinGb(gb);
    setSort("cheapest");
    document.getElementById("plan-explorer-table")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="plan-explorer">
      <div className="plan-explorer-main">
        <div className="plan-explorer-controls" role="group" aria-label={t("explorer.sort")}>
          <div className="plan-explorer-sort">
            <span className="plan-explorer-label">{t("explorer.sort")}</span>
            <div className="segmented">
              {sorts.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={sort === key ? "is-selected" : undefined}
                  aria-pressed={sort === key}
                  onClick={() => setSort(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="plan-explorer-filters">
            <label>
              <span className="plan-explorer-label">{t("explorer.filterData")}</span>
              <select value={minGb} onChange={(event) => setMinGb(Number(event.target.value))}>
                <option value={0}>{t("explorer.any")}</option>
                {dataSteps.map((gb) => (
                  <option key={gb} value={gb}>
                    {t("explorer.atLeastGb", { count: gb })}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="plan-explorer-label">{t("explorer.filterDays")}</span>
              <select value={minDays} onChange={(event) => setMinDays(Number(event.target.value))}>
                <option value={0}>{t("explorer.any")}</option>
                {DAY_STEPS.map((count) => (
                  <option key={count} value={count}>
                    {t("explorer.atLeastDays", { count })}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <p className="muted small" aria-live="polite">
          {t("explorer.showing", { shown: shown.length, total: plans.length })}
        </p>

        {shown.length === 0 ? (
          <div className="card plan-explorer-empty">
            <p>{t("explorer.none")}</p>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() => {
                setMinGb(0);
                setMinDays(0);
              }}
            >
              {t("explorer.reset")}
            </button>
          </div>
        ) : (
          <div className="plan-table-wrap" id="plan-explorer-table">
            <table className="plan-table">
              <caption className="visually-hidden">{t("explorer.title", { count: plans.length, country })}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("explorer.colData")}</th>
                  <th scope="col">{t("explorer.colDays")}</th>
                  <th scope="col">{t("explorer.colPrice")}</th>
                  <th scope="col">{t("explorer.colPerGb")}</th>
                  <th scope="col">
                    <span className="visually-hidden">{t("explorer.buy")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((plan) => {
                  const data = plan.daily ? t("explorer.perDay", { data: plan.dataLabel }) : plan.dataLabel;
                  const name = `${data} · ${dayLabel(plan.validityDays)}`;
                  return (
                    <tr key={plan.id} className={plan.bestValue ? "is-best" : undefined}>
                      <td data-label={t("explorer.colData")}>
                        <Link href={href(`/plans/${plan.slug}`)} className="plan-table-name">
                          <strong dir="ltr">{data}</strong>
                        </Link>
                        {plan.bestValue ? (
                          <span className="badge badge-best" title={t("explorer.bestValueHint")}>
                            {t("explorer.bestValue")}
                          </span>
                        ) : null}
                      </td>
                      <td data-label={t("explorer.colDays")}>{dayLabel(plan.validityDays)}</td>
                      <td data-label={t("explorer.colPrice")}>
                        <strong className="plan-table-price" dir="ltr">
                          {plan.priceText}
                        </strong>
                      </td>
                      <td data-label={t("explorer.colPerGb")} dir="ltr">
                        {plan.perGbText ?? t("explorer.noPerGb")}
                      </td>
                      <td className="plan-table-actions">
                        <Link className="button button-ghost button-small" href={href(`/plans/${plan.slug}`)}>
                          {t("explorer.details")}
                        </Link>
                        {plan.demo ? null : (
                          <form action={addToCartAction} data-analytics-cart-add>
                            <input type="hidden" name="planId" value={plan.id} />
                            <input type="hidden" name="quantity" value="1" />
                            <input type="hidden" name="checkout" value="1" />
                            <button
                              className="button button-small"
                              type="submit"
                              aria-label={t("explorer.buyAria", { plan: name, price: plan.priceText })}
                            >
                              {t("explorer.buy")}
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <aside className="plan-explorer-side">
        <DataCalculator onApply={applyEstimate} compact />
      </aside>
    </div>
  );
}
