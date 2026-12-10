/**
 * PostHog in the privacy and cookie policies: named only when it is configured,
 * in all four languages, with the same table shapes everywhere.
 */
import { describe, expect, it } from "vitest";
import { locales } from "@/lib/i18n/config";
import { legalDoc, type LegalBlock, type LegalContext } from "@/lib/legal-content";

const base: LegalContext = { email: "contact@esimprove.com", ga4Configured: false };

function text(locale: (typeof locales)[number], key: "privacy" | "cookies", ctx: LegalContext): string {
  const parts: string[] = [];
  const add = (block: LegalBlock) => {
    if (typeof block === "string") parts.push(block);
    else if ("table" in block) parts.push(...block.table.rows.flat());
    else if ("ul" in block) parts.push(...block.ul);
    else if ("ol" in block) parts.push(...block.ol);
    else if ("callout" in block) parts.push(block.callout);
    else if ("h3" in block) parts.push(block.h3);
  };
  for (const section of legalDoc(locale, key, ctx).sections) section.blocks.forEach(add);
  return parts.join("\n");
}

function tableShapes(locale: (typeof locales)[number], key: "privacy" | "cookies", ctx: LegalContext): string[] {
  return legalDoc(locale, key, ctx).sections.flatMap((section) =>
    section.blocks.map((block) =>
      typeof block === "string" ? "p" : "table" in block ? `t${block.table.rows.length}` : "x",
    ),
  );
}

describe("PostHog in the legal documents", () => {
  it.each(locales)("is not mentioned when PostHog is not configured (%s)", (locale) => {
    expect(text(locale, "privacy", base)).not.toContain("PostHog");
    expect(text(locale, "cookies", base)).not.toContain("PostHog");
    expect(text(locale, "cookies", base)).not.toContain("ph_*_posthog");
  });

  it.each(locales)("is listed as a recipient and in the cookie policy when configured (%s)", (locale) => {
    const ctx: LegalContext = { ...base, posthogConfigured: true, posthogRegion: "US" };
    expect(text(locale, "privacy", ctx)).toMatch(/PostHog \(.+\)/);
    const cookies = text(locale, "cookies", ctx);
    expect(cookies).toContain("ph_*_posthog");
    expect(cookies.match(/PostHog/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("names the region in the document's language and both regions when unknown", () => {
    const us = text("en", "privacy", { ...base, posthogConfigured: true, posthogRegion: "US" });
    const eu = text("en", "privacy", { ...base, posthogConfigured: true, posthogRegion: "EU" });
    const either = text("en", "privacy", { ...base, posthogConfigured: true });
    expect(us).toContain("PostHog (United States)");
    expect(eu).toContain("PostHog (European Union)");
    expect(either).toContain("PostHog (United States or European Union)");
    expect(text("fr", "privacy", { ...base, posthogConfigured: true, posthogRegion: "EU" })).toContain(
      "PostHog (Union européenne)",
    );
  });

  it("keeps the same document shape in every language", () => {
    const ctx: LegalContext = { ...base, ga4Configured: true, posthogConfigured: true };
    for (const key of ["privacy", "cookies"] as const) {
      const reference = tableShapes("en", key, ctx);
      for (const locale of locales) expect(tableShapes(locale, key, ctx)).toEqual(reference);
    }
  });
});
