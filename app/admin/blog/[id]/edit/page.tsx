import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/guards";
import { getDb, type Database } from "@/lib/db/client";
import { destinations as destinationsTable } from "@/lib/db/schema";
import { getBlogArticleAdmin, listAllCategories, listAllPublishedArticles, listAllTags } from "@/lib/blog";
import { blogArticlePath, loadBlogMeta } from "@/lib/blog-meta";
import { EDITORIAL_ARTICLES } from "@/lib/editorial";
import { TRAVEL_GUIDES } from "@/lib/travel-guides";
import { getRevision } from "@/lib/ai-agent/drafts";
import { ArticleForm } from "../../article-form";

export const metadata: Metadata = {
  title: "Edit article",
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

export default async function EditArticlePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; indexnow?: string; revision?: string }>;
}) {
  await requireStaff("/admin/blog", "blog");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const db = await getDb();
  const [article, meta, categories, tags, links, revision] = await Promise.all([
    getBlogArticleAdmin(db, id),
    loadBlogMeta(db, id),
    listAllCategories(db),
    listAllTags(db),
    linkOptions(db, id),
    getRevision(db, id),
  ]);
  if (!article) notFound();
  const livePath = blogArticlePath(article.slug, meta.lang);

  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Content</p>
          <h1>Edit article</h1>
          <p className="muted">{article.title}</p>
        </div>
        <div className="row gap-8">
          {article.status === "published" ? (
            <Link href={livePath} className="btn btn-secondary" target="_blank">View live</Link>
          ) : null}
          <Link href="/admin/blog" className="link-button">← Back to articles</Link>
        </div>
      </div>
      {revision && query.revision === "failed" ? (
        <div className="alert alert-error" role="alert">
          Not published. The old article was changed or deleted after this version was made. Run “Improve” again in the AI Agent.
        </div>
      ) : null}
      {revision ? (
        <div className="alert alert-warn">
          {revision.kind === "improved"
            ? `This is a new version of “${revision.sourceTitle}”. Publish puts it at /blog/${revision.sourceSlug} in place of the old text. The address stays the same.`
            : `This is the old text of /blog/${revision.sourceSlug}. Publish puts it back.`}
        </div>
      ) : null}
      {query.saved === "published" && query.indexnow ? (
        <p className="muted small">Bing / IndexNow: {query.indexnow === "skipped" ? "not sent (INDEXNOW_KEY is not set, or this is not the live site)" : query.indexnow}</p>
      ) : null}
      <ArticleForm
        key={article.updatedAt.toISOString()}
        article={article}
        meta={meta}
        categories={categories}
        tags={tags}
        destinations={links.destinations}
        articles={links.articles}
        justSaved={query.saved}
      />
    </>
  );
}
