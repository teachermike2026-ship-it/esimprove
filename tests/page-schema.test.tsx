import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-nonce": "test-nonce" }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/lib/i18n/server", async () => {
  const { en } = await import("@/lib/i18n/dictionaries/en");
  const words = en as Record<string, string>;
  return {
    getLocale: async () => "en",
    getI18n: async () => ({ locale: "en", t: (key: string) => words[key] ?? key, href: (path: string) => path }),
  };
});

import { JsonLd } from "@/components/json-ld";
import { getGuide, guides } from "@/lib/guides";
import { articleSchema, collectionSchema, faqSchema, PAGE_DATES } from "@/lib/page-schema";

const source = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");

/** The JSON a page hands to <JsonLd>, taken from its element tree. */
async function pageData(file: string): Promise<Record<string, unknown>> {
  const page = (await import(/* @vite-ignore */ file)) as { default: () => Promise<React.ReactElement> };
  const tree = (await page.default()) as React.ReactElement<{ children: React.ReactNode }>;
  const children = [tree.props.children].flat() as React.ReactElement<{ data: Record<string, unknown> }>[];
  return children.find((child) => child?.type === JsonLd)!.props.data;
}

describe("page descriptions for search engines and AI tools", () => {
  it("describes the phone check and the install guides as dated articles", async () => {
    for (const [file, path, dates] of [
      ["../app/compatibility/page", "/compatibility", PAGE_DATES.compatibility],
      ["../app/guides/page", "/guides", PAGE_DATES.guides],
    ] as const) {
      const data = await pageData(file);
      expect(data["@type"]).toBe("Article");
      expect(data.url).toMatch(new RegExp(`${path}$`));
      expect(data.datePublished).toBe(`${dates.published}T00:00:00Z`);
      expect(data.dateModified).toBe(`${dates.updated}T00:00:00Z`);
      expect(String(data.headline)).not.toContain(".title");
    }
    expect((await pageData("../app/guides/page")).hasPart).toHaveLength(guides.length);
  });

  it("lists only questions that are on the legal FAQ page", async () => {
    const data = await pageData("../app/legal/faq/page");
    expect(data["@type"]).toBe("FAQPage");
    const questions = data.mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>;
    expect(questions).toHaveLength(6);
    const text = source("app/legal/faq/page.tsx");
    for (const question of questions) {
      expect(text).toContain(question.name);
      expect(text).toContain(question.acceptedAnswer.text);
    }
  });

  it("lists pages in order, without prices", () => {
    const data = collectionSchema({
      title: "Regions", description: "All regions", url: "https://esimprove.com/regions", locale: "en",
      items: [{ name: "Europe", url: "https://esimprove.com/regions/europe" }, { name: "Asia", url: "https://esimprove.com/regions/asia" }],
    });
    expect(data.mainEntity).toMatchObject({ "@type": "ItemList", numberOfItems: 2 });
    expect(data.mainEntity.itemListElement.map((item) => [item.position, item.name])).toEqual([[1, "Europe"], [2, "Asia"]]);
    expect(JSON.stringify(data)).not.toMatch(/price|offer/i);
  });

  it.each(["app/regions/page.tsx", "app/regions/[slug]/page.tsx", "app/destinations/page.tsx", "app/plans/page.tsx"])("%s carries its list", (file) => {
    expect(source(file)).toContain("data={collectionSchema({");
  });

  it("gives every guide a real publishing day", () => {
    for (const guide of guides) {
      expect(guide.publishedAt).toMatch(/^2026-\d\d-\d\d$/);
      if (guide.updatedAt) expect(guide.updatedAt >= guide.publishedAt).toBe(true);
    }
    expect(getGuide("what-is-an-esim")!.publishedAt).toBe("2026-11-27");
  });

  it("writes safe JSON with the page's nonce", async () => {
    const article = articleSchema({ title: "</script><b>", description: "d", url: "u", locale: "en", published: "2026-11-23", updated: "2026-11-23" });
    const html = renderToStaticMarkup(await JsonLd({ data: article }));
    expect(html).toContain('nonce="test-nonce"');
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(JSON.parse(html.replace(/^<script[^>]*>|<\/script>$/g, "")).headline).toBe("</script><b>");
    expect(faqSchema("u", [{ question: "Q", answer: "A" }]).mainEntity).toHaveLength(1);
  });
});
