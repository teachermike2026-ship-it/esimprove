/**
 * The Android app's plain plan line shows GB from 1000 MB up ("1 GB of internet
 * in France for 7 days", not "1000 MB ..."), and MB below.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { appDataLabel, appPlanLine } from "@/lib/app-plan-line";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { createTranslator } from "@/lib/i18n/translate";

const strip = (text: string) => text.replace(/[\u2066\u2069]/g, "");

describe("app plan data label", () => {
  it("shows GB from 1000 MB up", () => {
    expect(appDataLabel(1000)).toBe("1 GB");
    expect(appDataLabel(1024)).toBe("1 GB");
    expect(appDataLabel(1500)).toBe("1.5 GB");
    expect(appDataLabel(1536)).toBe("1.5 GB");
    expect(appDataLabel(2000)).toBe("2 GB");
    expect(appDataLabel(3072)).toBe("3 GB");
    expect(appDataLabel(5120)).toBe("5 GB");
    expect(appDataLabel(10000)).toBe("10 GB");
    expect(appDataLabel(20480)).toBe("20 GB");
  });

  it("keeps MB below 1000 MB", () => {
    expect(appDataLabel(100)).toBe("100 MB");
    expect(appDataLabel(500)).toBe("500 MB");
    expect(appDataLabel(999)).toBe("999 MB");
  });

  it("reads '1 GB of internet in France for 7 days' in the app line, in every language", () => {
    const line = (locale: "en" | "fr" | "es" | "ar", country: string) =>
      strip(appPlanLine(createTranslator(getDictionary(locale) as Record<string, string>), { data: appDataLabel(1000), country, days: 7, kind: "data" }));
    expect(line("en", "France")).toBe("1 GB of internet in France for 7 days");
    expect(line("fr", "France")).toBe("France : 1 GB d'internet pendant 7 jours");
    expect(line("es", "Francia")).toBe("1 GB de internet en Francia durante 7 días");
    expect(line("ar", "فرنسا")).toBe("1 GB إنترنت في فرنسا لمدة 7 أيام");
  });

  it("is what the plan page uses for the app line", () => {
    const page = readFileSync(path.join(process.cwd(), "app/plans/[slug]/page.tsx"), "utf8");
    expect(page).toMatch(/appPlanLine\(t, \{\s*data: appDataLabel\(plan\.dataMb\),/);
  });
});
