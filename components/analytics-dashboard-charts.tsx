"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function DashboardAutoRefresh({ intervalMs = 60_000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(id);
  }, [router, intervalMs]);
  return null;
}

type DonutSegment = { label: string; value: number; color: string };

/**
 * Ring chart with its legend. Each part is a dashed circle, so a single part of
 * 100% still draws a full ring (an arc from a point back to the same point is
 * drawn as nothing). The ring keeps its size inside the card; the legend sits
 * beside it and moves below when the card is narrow (see admin.css).
 */
export function DonutChart({
  segments,
  total,
  centerLabel,
  ariaLabel,
  size = 140,
}: {
  segments: DonutSegment[];
  total?: number;
  centerLabel?: string;
  ariaLabel: string;
  size?: number;
}) {
  const sum = total ?? segments.reduce((acc, s) => acc + s.value, 0);
  const radius = 15.915; // circumference 100: dash lengths are percentages
  const stroke = 5.2;
  const visible = segments.filter((s) => s.value > 0);
  const gap = visible.length > 1 ? 0.8 : 0;
  let offset = 25; // start at 12 o'clock
  const formatted = sum >= 1000 ? `${(sum / 1000).toFixed(1)}K` : sum.toLocaleString();

  return (
    <div className="donut-chart">
      <svg className="donut-ring" viewBox="0 0 42 42" style={{ width: size, height: size }} role="img" aria-label={ariaLabel}>
        <title>{ariaLabel}</title>
        <circle cx="21" cy="21" r={radius} fill="none" stroke="var(--a-border)" strokeWidth={stroke} />
        {sum > 0
          ? visible.map((segment) => {
              const percent = (segment.value / sum) * 100;
              const length = Math.max(0.6, percent - gap);
              const circle = (
                <circle
                  key={segment.label}
                  cx="21"
                  cy="21"
                  r={radius}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${length} ${100 - length}`}
                  strokeDashoffset={offset}
                >
                  <title>{`${segment.label}: ${segment.value.toLocaleString()} (${percent.toFixed(1)}%)`}</title>
                </circle>
              );
              offset -= percent;
              return circle;
            })
          : null}
        {centerLabel ? (
          <>
            <text x="21" y="21.5" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="var(--a-text)">
              {formatted}
            </text>
            <text x="21" y="27.5" textAnchor="middle" fontSize="3.6" fill="var(--a-muted)">
              {centerLabel}
            </text>
          </>
        ) : null}
      </svg>
      <ul className="donut-legend">
        {segments.map((segment) => (
          <li key={segment.label}>
            <span className="donut-dot" style={{ background: segment.color }} />
            <span className="donut-label">{segment.label}</span>
            <span className="donut-value">
              {sum > 0 ? `${((segment.value / sum) * 100).toFixed(1)}%` : "0%"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FunnelChart({
  stages,
  ariaLabel,
}: {
  stages: { label: string; count: number; rate: string | null }[];
  ariaLabel: string;
}) {
  const max = Math.max(1, ...stages.map((s) => s.count));
  return (
    <div className="funnel-chart" role="img" aria-label={ariaLabel}>
      {stages.map((stage, i) => (
        <div key={stage.label} className="funnel-stage">
          <div className="funnel-bar-wrap">
            <div
              className="funnel-bar"
              style={{
                width: `${Math.max(4, (stage.count / max) * 100)}%`,
                opacity: 1 - i * 0.08,
              }}
            />
          </div>
          <div className="funnel-info">
            <span className="funnel-label">{stage.label}</span>
            <span className="funnel-count">{stage.count.toLocaleString()}</span>
            {stage.rate ? <span className="funnel-rate">{stage.rate}</span> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

export function MiniSparkline({
  data,
  color = "var(--a-green)",
  width = 100,
  height = 32,
}: {
  data: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (data.length < 2) return null;
  const max = Math.max(1, ...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const pad = 2;
  const step = (width - pad * 2) / (data.length - 1);
  const points = data.map((v, i) => `${pad + i * step},${pad + (height - pad * 2) * (1 - (v - min) / range)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="kpi-sparkline">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
