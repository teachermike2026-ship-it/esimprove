import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getGuide } from "@/lib/guides";
import { guideTranslation } from "@/lib/guide-translations";
import { EDITORIAL_ARTICLES } from "@/lib/editorial";

describe("translated guides", () => {
  const english = getGuide("what-is-an-esim")!;

  it.each(["ar", "es", "fr"] as const)("has the complete eSIM guide in %s", (locale) => {
    const text = guideTranslation("what-is-an-esim", locale)!;
    expect(text.summary.length).toBeGreaterThanOrEqual(120);
    expect(text.summary.length).toBeLessThanOrEqual(165);
    expect(text.title).toContain("eSIM");
    expect(`${text.title} | Esimprove`.length).toBeLessThanOrEqual(70);
    expect(text.sections.map((s) => [s.paragraphs.length, s.bullets?.length ?? 0])).toEqual(
      english.sections.map((s) => [s.paragraphs.length, s.bullets?.length ?? 0]),
    );
    const all = JSON.stringify(text);
    for (const section of english.sections) for (const paragraph of section.paragraphs) expect(all).not.toContain(paragraph);
    expect(all).not.toMatch(/\$\s?\d/);
    if (locale === "ar") for (const section of text.sections) for (const paragraph of section.paragraphs) expect(paragraph).toMatch(/[\u0600-\u06FF]{3}/);
  });

  it("leaves English and untranslated guides on the English text", () => {
    expect(guideTranslation("what-is-an-esim", "en")).toBeUndefined();
    expect(guideTranslation("install-ios", "ar")).toBeUndefined();
  });

  it("marks only untranslated text as English", () => {
    const page = readFileSync("app/guides/[slug]/page.tsx", "utf8");
    expect(page).toContain('inLanguage: translated ? locale : "en"');
    expect(page).toContain('<p className="lead">{translated.summary}</p>');
  });
});

describe("articles answer the searches Google already shows them for", () => {
  it.each([
    ["vietnam-esim-plans-coverage", "Does eSIM work in Vietnam?", "How to use an eSIM in Vietnam"],
    ["thailand-esim-travel-guide", "Does eSIM work in Thailand?", "How to use an eSIM in Thailand"],
  ])("%s", (slug, ...headings) => {
    const article = EDITORIAL_ARTICLES.find((item) => item.slug === slug)!;
    const h2 = article.body.flatMap((block) => (typeof block !== "string" && "h2" in block ? [block.h2] : []));
    expect(h2).toEqual(expect.arrayContaining(headings));
    expect(article.quickAnswer).toMatch(/^Yes, eSIM works in /);
  });
});
