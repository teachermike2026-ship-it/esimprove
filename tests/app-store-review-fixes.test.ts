/**
 * Fixes from the Play review audit (2026-12-12): no link to the website's
 * payment terms inside the app, no fixed destination count in the English
 * home title, and Google Play product titles that say "1 day".
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { playDescription, playTitle, type CatalogPlan } from "@/lib/play-billing/catalog";

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

describe("payment terms are not linked inside the app", () => {
  const css = read("app/android-app.css");

  it("hides every link to /legal/payments in website_only and play_billing app tabs", () => {
    expect(css).toMatch(/html\[data-app-purchase="website_only"\] a\[href\*="\/legal\/payments"\] \{\s*display: none !important;\s*\}/);
  });

  it("applies only inside the app: the rule is scoped to the app attribute", () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]*\/legal\/payments[^{}]*\{/g) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      for (const selector of rule.replace("{", "").split(",")) {
        if (selector.includes("/legal/payments")) expect(selector.trim()).toMatch(/^html\[data-app-purchase="website_only"\] /);
      }
    }
  });

  it("the website footer still links to the payment terms", () => {
    expect(read("components/site-footer.tsx")).toContain('{ href: "/legal/payments", labelKey: "footer.payments" }');
  });
});

describe("no fixed destination count in the home title", () => {
  it.each(["en", "fr", "es", "ar"] as const)("%s home title and description name no number of destinations", (locale) => {
    const dict = getDictionary(locale) as Record<string, string>;
    expect(dict["home.metaTitle"]).not.toMatch(/\d/);
    expect(dict["home.metaDescription"]).not.toMatch(/\b2\d\d\+?/);
  });
});

describe("Google Play product titles", () => {
  const plan = (name: string) => ({ slug: "esim-vn-5-daily", name }) as unknown as CatalogPlan;

  it('says "1 day", not "1 days"', () => {
    expect(playTitle(plan("Vietnam 5 GB · 1 days"))).toBe("Vietnam 5 GB · 1 day eSIM");
    expect(playTitle(plan("France 1GB 1Days"))).toBe("France 1GB 1Day eSIM");
    expect(playDescription(plan("Vietnam 5 GB · 1 days"))).toContain("Data-only eSIM: Vietnam 5 GB · 1 day.");
  });

  it("leaves other durations alone", () => {
    expect(playTitle(plan("France 3 GB · 30 days"))).toBe("France 3 GB · 30 days eSIM");
    expect(playTitle(plan("Japan 1 GB · 11 days"))).toBe("Japan 1 GB · 11 days eSIM");
    expect(playTitle(plan("Spain 1GB 7Days"))).toBe("Spain 1GB 7Days eSIM");
  });
});
