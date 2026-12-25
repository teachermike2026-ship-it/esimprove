import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

describe("plan pages", () => {
  const page = source("app/plans/[slug]/page.tsx");
  const at = (part: string) => {
    expect(page.split(part), part).toHaveLength(2);
    return page.indexOf(part);
  };

  it("show the buy box right after the plan's facts and before every text", () => {
    const order = [
      'className="plan-detail-stats"',
      '<aside className="checkout-sidebar"',
      't("catalog.buyPlan")',
      't("catalog.coverageNote")',
      'aria-labelledby="plan-included"',
      'aria-labelledby="plan-before"',
      'aria-labelledby="plan-faqs"',
      'aria-labelledby="related-plans"',
    ].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("put the buttons before the detail lines on small screens, on the website only", () => {
    const css = source("app/globals.css");
    expect(css).toMatch(
      /html:not\(\[data-android-app="1"\]\) \.plan-split > \.checkout-sidebar > \.summary-card > :is\(\.summary-row, \.summary-total\) \{\s*order: 1;/,
    );
  });

  it("keep the app's own order: the summary stays after the texts there", () => {
    expect(source("app/android-app-ui.css")).toMatch(
      /html\[data-android-app="1"\] \.plan-split > \.checkout-sidebar \{\s*order: 1;/,
    );
  });
});
