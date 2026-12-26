/**
 * Admin articles that replace a built-in one (lib/editorial, lib/travel-guides)
 * at the same address. A row `blog-override:<slug>` names the admin article; it
 * counts only while that article is published, so unpublishing or deleting it
 * brings the built-in article back.
 */
import { cache } from "react";
import { and, eq, inArray, isNotNull, like, lte } from "drizzle-orm";
import type { Database, DatabaseExecutor } from "@/lib/db/client";
import { blogArticles, systemSettings } from "@/lib/db/schema";
import { newId } from "@/lib/ids";

const PREFIX = "blog-override:";

/** Slugs of built-in articles that are replaced now, with the date of the new text. */
export const publishedOverrides = cache(async (db: Database): Promise<Map<string, Date>> => {
  try {
    const rows = await db
      .select({ key: systemSettings.key, value: systemSettings.value })
      .from(systemSettings)
      .where(like(systemSettings.key, `${PREFIX}%`));
    if (rows.length === 0) return new Map();
    const slugOf = new Map(rows.map((row) => [String(row.value.articleId ?? ""), row.key.slice(PREFIX.length)]));
    const live = await db
      .select({ id: blogArticles.id, slug: blogArticles.slug, updatedAt: blogArticles.updatedAt })
      .from(blogArticles)
      .where(
        and(
          inArray(blogArticles.id, [...slugOf.keys()]),
          eq(blogArticles.status, "published"),
          isNotNull(blogArticles.publishedAt),
          lte(blogArticles.publishedAt, new Date()),
        ),
      );
    return new Map(live.filter((row) => slugOf.get(row.id) === row.slug).map((row) => [row.slug, row.updatedAt]));
  } catch (error) {
    // Built-in articles must keep working when the database does not.
    console.error("Blog overrides could not be loaded:", error instanceof Error ? error.name : "unknown error");
    return new Map();
  }
});

/** The admin article allowed to use a built-in article's address, or null. */
export async function overrideArticleId(db: DatabaseExecutor, slug: string): Promise<string | null> {
  const [row] = await db
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(eq(systemSettings.key, `${PREFIX}${slug}`))
    .limit(1);
  return row ? String(row.value.articleId ?? "") : null;
}

export async function saveOverride(db: DatabaseExecutor, slug: string, articleId: string): Promise<void> {
  await db
    .insert(systemSettings)
    .values({ id: newId("sysset"), key: `${PREFIX}${slug}`, value: { articleId } })
    .onConflictDoUpdate({ target: systemSettings.key, set: { value: { articleId }, updatedAt: new Date() } });
}
