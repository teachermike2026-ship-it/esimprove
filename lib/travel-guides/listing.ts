import type { Database } from "@/lib/db/client";
import { listBlogCards, listBlogCategories, type BlogCard, type BlogCategoryLink } from "@/lib/blog-public";
import { EDITORIAL_CATEGORIES } from "@/lib/editorial";
import { publishedOverrides } from "@/lib/blog-overrides";
import { TRAVEL_GUIDES, isTravelGuideSlug, travelGuideCards } from "@/lib/travel-guides";

/** Every public blog card (editorial, travel guides and CMS), newest first. */
export async function listAllBlogCards(
  db: Database,
  options: { categorySlug?: string; query?: string } = {},
): Promise<BlogCard[]> {
  const overrides = await publishedOverrides(db);
  const others = (await listBlogCards(db, options)).filter((card) => !isTravelGuideSlug(card.slug) || overrides.has(card.slug));
  return [...travelGuideCards(options).filter((card) => !overrides.has(card.slug)), ...others].sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
}

export async function listAllBlogCategories(db: Database): Promise<BlogCategoryLink[]> {
  const listed = new Map((await listBlogCategories(db)).map((category) => [category.slug, { ...category }]));
  for (const category of EDITORIAL_CATEGORIES) {
    const extra = TRAVEL_GUIDES.filter((guide) => guide.category === category.slug).length;
    if (!extra) continue;
    const existing = listed.get(category.slug);
    if (existing) existing.count += extra;
    else listed.set(category.slug, { ...category, count: extra });
  }
  return [...listed.values()];
}
