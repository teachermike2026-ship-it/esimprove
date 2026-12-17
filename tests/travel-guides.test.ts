/** The ten travel guides of 17 December 2026: content, links, listing and app mode. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DatabaseHandle } from "@/lib/db/client";
import { makeTestDb } from "./helpers/db";
import { travelGuideJsonLd } from "@/components/blog/travel-guide-page";
import { listBlogCards } from "@/lib/blog-public";
import { isEditorialSlug } from "@/lib/editorial";
import { guides } from "@/lib/guides";
import { buildLlmsFullTxt, buildLlmsTxt } from "@/lib/llms-txt";
import { buildSitemap } from "@/lib/sitemap";
import { TRAVEL_GUIDES, hasPrice, isTravelGuideSlug, travelGuideCard, travelGuideCards, travelGuideTexts } from "@/lib/travel-guides";
import { listAllBlogCards, listAllBlogCategories } from "@/lib/travel-guides/listing";

const ROOT = process.cwd();

describe("travel guides", () => {
  it("has ten guides that do not collide with other articles", () => {
    expect(TRAVEL_GUIDES).toHaveLength(10);
    for (const field of ["slug", "title", "seoTitle", "description"] as const) {
      expect(new Set(TRAVEL_GUIDES.map((guide) => guide[field])).size, field).toBe(10);
    }
    for (const guide of TRAVEL_GUIDES) {
      expect(isEditorialSlug(guide.slug), guide.slug).toBe(false);
      expect(guide.publishedAt).toBe("2026-12-17");
    }
  });

  it.each(TRAVEL_GUIDES.map((guide) => [guide.slug, guide] as const))("%s links only to pages that exist", (_slug, guide) => {
    const links = [...travelGuideTexts(guide).join("\n").matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]!);
    expect(links.length).toBeGreaterThanOrEqual(3);
    for (const link of [...links, guide.cta.href, ...guide.related.map((slug) => `/blog/${slug}`)]) {
      if (link.startsWith("/blog/")) expect(isTravelGuideSlug(link.slice(6)) || isEditorialSlug(link.slice(6)), link).toBe(true);
      else if (link.startsWith("/guides/")) expect(guides.some((item) => `/guides/${item.slug}` === link), link).toBe(true);
      else if (/^\/(destinations|regions)\//.test(link)) expect(link).toMatch(/^\/(destinations|regions)\/[a-z0-9-]+$/);
      else expect(existsSync(join(ROOT, "app", link, "page.tsx")), link).toBe(true);
    }
    const ids = guide.body.flatMap((block) => (typeof block !== "string" && "h2" in block ? [block.id] : []));
    expect(new Set(ids).size).toBe(ids.length);
    expect(guide.faq).toHaveLength(6);
    expect(guide.body.filter((block) => typeof block !== "string" && "button" in block)).toHaveLength(1);
  });

  it("has Article, FAQ and breadcrumb markup, and no ratings", () => {
    for (const guide of TRAVEL_GUIDES) {
      const text = travelGuideJsonLd(guide);
      const types = (JSON.parse(text)["@graph"] as Array<{ "@type": string }>).map((item) => item["@type"]);
      expect(types).toEqual(["Article", "BreadcrumbList", "FAQPage", ...(guide.howTo ? ["HowTo"] : [])]);
      expect(text).toContain("SpeakableSpecification");
      expect(text).not.toMatch(/aggregateRating|reviewRating/);
    }
  });

  it("keeps website prices out of the cards, which the Android app also shows", () => {
    for (const guide of TRAVEL_GUIDES) expect(hasPrice(travelGuideCard(guide).excerpt + guide.title), guide.slug).toBe(false);
  });
});

describe("travel guides on the blog, sitemap and llms.txt", () => {
  let handle: DatabaseHandle;
  beforeAll(async () => {
    handle = await makeTestDb();
  });
  afterAll(async () => handle.close());

  it("lists them first on the blog, in their category and in search", async () => {
    const before = (await listBlogCards(handle.db)).length;
    const cards = await listAllBlogCards(handle.db);
    expect(cards).toHaveLength(before + 10);
    expect(cards.slice(0, 10).every((card) => isTravelGuideSlug(card.slug))).toBe(true);
    expect(travelGuideCards({ query: "umrah" }).map((card) => card.slug)).toEqual(["esim-for-umrah-saudi-arabia"]);
    const category = (await listAllBlogCategories(handle.db)).find((item) => item.slug === "destination-guides")!;
    expect(category.count).toBe((await listAllBlogCards(handle.db, { categorySlug: "destination-guides" })).length);
  });

  it("adds each one once to the sitemap, English only, and to llms.txt", async () => {
    const entries = await buildSitemap(handle.db);
    const short = await buildLlmsTxt(handle.db, "https://esimprove.com");
    const full = await buildLlmsFullTxt(handle.db, "https://esimprove.com");
    for (const guide of TRAVEL_GUIDES) {
      const matches = entries.filter((entry) => entry.url.endsWith(`/blog/${guide.slug}`));
      expect(matches, guide.slug).toHaveLength(1);
      expect(matches[0]!.alternates).toBeUndefined();
      expect(short).toContain(`- [${guide.title}](https://esimprove.com/blog/${guide.slug}): ${guide.description}`);
      expect(full).toContain(`https://esimprove.com/blog/${guide.slug}`);
    }
  });

  it("reserves the slugs in the admin", () => {
    expect(readFileSync(join(ROOT, "app/admin/blog/actions.ts"), "utf8")).toContain("isTravelGuideSlug(slug)");
  });
});
