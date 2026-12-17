/** Dark mode in the checkout: Whop's form follows the page theme, and yellow labels stay readable. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

describe("checkout in dark mode", () => {
  it("gives Whop's see-through form the theme of the page, also when it changes", () => {
    const component = source("components/whop-embedded-checkout.tsx");
    expect(component).toContain("const theme = usePageTheme();");
    expect(component).toContain("appearance={WHOP_APPEARANCE[theme]}");
    expect(component).toMatch(/dark: \{ theme: \{ appearance: "dark"/);
    expect(component).toMatch(/light: \{ theme: \{ appearance: "light"/);
    expect(source("components/theme-toggle.tsx")).toContain("export function usePageTheme(): Theme");
  });

  it("shows yellow labels in light yellow instead of brown", () => {
    const rule = /([^{}]+)\{\s*color: var\(--gold\);\s*\}/.exec(source("app/dark-mode.css"))?.[1] ?? "";
    for (const name of [".badge-warning", ".badge-demo", ".payment-status-chip", ".crypto-status-list li.is-current"]) {
      expect(rule).toContain(`html[data-theme="dark"] ${name}`);
    }
  });
});
