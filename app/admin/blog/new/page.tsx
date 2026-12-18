import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/guards";
import { getDb, type Database } from "@/lib/db/client";
import { destinations as destinationsTable } from "@/lib/db/schema";
import { listAllCategories, listAllPublishedArticles, listAllTags } from "@/lib/blog";
import { EDITORIAL_ARTICLES } from "@/lib/editorial";
import { TRAVEL_GUIDES } from "@/lib/travel-guides";
import { ArticleForm } from "../article-form";

export const metadata: Metadata = {
  title: "New article",
  robots: { index: false, follow: false },
};

/** Country pages and published articles offered as links in the editor. */
async function linkOptions(db: Database, excludeId?: string) {
  const [destinations, published] = await Promise.all([
    db.select({ slug: destinationsTable.slug, name: destinationsTable.name }).from(destinationsTable).orderBy(asc(destinationsTable.name)),
    listAllPublishedArticles(db),
  ]);
  return {
    destinations,
    articles: [
      ...published.filter((a) => a.id !== excludeId).map((a) => ({ slug: a.slug, name: a.title })),
      ...[...EDITORIAL_ARTICLES, ...TRAVEL_GUIDES].map((a) => ({ slug: a.slug, name: `${a.title} (guide)` })),
    ],
  };
}

export default async function NewArticlePage() {
  await requireStaff("/admin/blog/new", "blog");
  const db = await getDb();
  const [categories, tags, links] = await Promise.all([listAllCategories(db), listAllTags(db), linkOptions(db)]);

  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Content</p>
          <h1>New article</h1>
        </div>
        <Link href="/admin/blog" className="link-button">← Back to articles</Link>
      </div>
      <ArticleForm categories={categories} tags={tags} destinations={links.destinations} articles={links.articles} />
    </>
  );
}
