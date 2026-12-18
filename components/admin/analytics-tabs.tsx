"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The Analytics section tabs. On small screens they are one row that scrolls
 * sideways; the open tab is scrolled into view (without moving the page).
 */
export function AnalyticsTabs({ children }: { children: ReactNode }) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = row.current;
    const active = nav?.querySelector<HTMLElement>("[aria-current='page']");
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    const navBox = nav.getBoundingClientRect();
    const tabBox = active.getBoundingClientRect();
    if (tabBox.left < navBox.left || tabBox.right > navBox.right) {
      nav.scrollLeft += tabBox.left - navBox.left - (navBox.width - tabBox.width) / 2;
    }
  });
  return (
    <nav ref={row} className="analytics-tabs" aria-label="Analytics sections">
      {children}
    </nav>
  );
}
