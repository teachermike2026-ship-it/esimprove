/** Admin area and header improvements (December 2026). */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { signInDestination } from "@/lib/validation";
import { DonutChart } from "@/components/analytics-dashboard-charts";

const read = (path: string) => readFileSync(path, "utf8");

describe("sign-in destination", () => {
  it("sends staff straight to the admin area when no other page was asked for", () => {
    for (const next of [undefined, null, "", "/portal", "/portal/", "/es/portal", "/ar/portal"]) {
      expect(signInDestination(next, true)).toBe("/admin");
    }
  });
  it("keeps a real page that staff asked for", () => {
    expect(signInDestination("/admin/orders", true)).toBe("/admin/orders");
    expect(signInDestination("/checkout?plan=x", true)).toBe("/checkout?plan=x");
  });
  it("keeps the customer flow unchanged", () => {
    expect(signInDestination(undefined, false)).toBe("/portal");
    expect(signInDestination("/portal", false)).toBe("/portal");
    expect(signInDestination("/checkout", false)).toBe("/checkout");
  });
  it("never follows an unsafe address", () => {
    expect(signInDestination("//evil.example", false)).toBe("/portal");
    expect(signInDestination("https://evil.example", true)).toBe("/admin");
  });
  it("is used by both the sign-in action and the sign-in page", () => {
    expect(read("lib/auth/actions.ts")).toContain("signInDestination(");
    expect(read("app/login/page.tsx")).toContain("signInDestination(");
  });
});

describe("dropdown menus", () => {
  const source = read("components/close-menus-on-navigate.tsx");
  it("close on an outside tap, on Esc, and on picking an item", () => {
    expect(source).toContain('addEventListener("click"');
    expect(source).toContain('"Escape"');
    expect(source).toMatch(/a\[href\]/);
  });
  it("cover the site header menus and the admin account menu", () => {
    expect(source).toContain("details.es-account");
    expect(read("components/admin/admin-shell.tsx")).toContain('useDismissibleMenus("details.as-profile")');
  });
});

describe("analytics dashboard", () => {
  const page = read("app/admin/analytics/page.tsx");
  it("uses SVG flags and outline icons, not emoji", () => {
    expect(page).toContain("<CountryFlag");
    expect(page).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(page).not.toContain("countryFlag(");
  });
  it("draws a full ring for a single 100% slice", () => {
    const html = renderToStaticMarkup(
      createElement(DonutChart, { segments: [{ label: "desktop", value: 4, color: "#2563eb" }], size: 120, ariaLabel: "Visitors by device" }),
    );
    expect(html).toContain('viewBox="0 0 42 42"');
    expect(html).toMatch(/stroke-dasharray="100(\.0+)? 0"/);
  });
  it("lays out tabs as one sideways row on phones and the admin with a bottom bar", () => {
    const css = read("app/admin/admin.css");
    expect(css).toMatch(/\.analytics-tabs \{[^}]*flex-wrap: nowrap;[^}]*overflow-x: auto;/);
    expect(css).toContain(".as-bottom-bar");
    expect(read("components/admin/admin-shell.tsx")).toContain("<BottomBar");
  });
});
