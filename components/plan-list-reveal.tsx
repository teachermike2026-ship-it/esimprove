"use client";

import { useId, useState, type ReactNode } from "react";

/**
 * The full plan list behind a "See all plans" button. The plans are always in
 * the page (search engines, no JavaScript); app/plan-choices.css hides them
 * while collapsed, on the website only. The Android app shows them at once.
 */
export function PlanListReveal({ showLabel, hideLabel, children }: { showLabel: string; hideLabel: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="plan-reveal" data-open={open ? "" : undefined}>
      <p className="plan-reveal-action" data-web-only="">
        <button type="button" className="button button-ghost" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {open ? hideLabel : showLabel}
        </button>
      </p>
      <div id={id} className="plan-reveal-list">
        {children}
      </div>
    </div>
  );
}
