"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  blogArticles,
  blogArticleTags,
  blogCategories,
  blogTags,
  destinations,
} from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import {
  htmlToText,
  isValidSlug,
  normalizeSlug,
  sanitizeBlogHtml,
} from "@/lib/sanitize";
import { isEditorialSlug } from "@/lib/editorial";
import { isTravelGuideSlug } from "@/lib/travel-guides";
import {
  BLOG_LANGS,
  blogArticlePath,
  deleteBlogMeta,
  isRealDate,
  normalizeBlogMeta,
  saveBlogMeta,
  type BlogLang,
} from "@/lib/blog-meta";
import { checkBlogImage, saveBlogImage } from "@/lib/blog-media";
import { submitToIndexNow } from "@/lib/indexnow";
import { overrideArticleId } from "@/lib/blog-overrides";
import { deleteRevision, getRevision, publishRevision } from "@/lib/ai-agent/drafts";

export type BlogActionState = {
  ok?: boolean;
  error?: string;
  id?: string;
  slug?: string;
  status?: "draft" | "published" | "scheduled";
  /** Result of telling Bing/IndexNow about a newly published article. */
  indexNow?: string;
};

function str(formData: FormData, key: string, max = 2000): string {
  return String(formData.get(key) ?? "").trim().slice(0, max);
}

function parseStatus(value: string): "draft" | "published" | "scheduled" {
  return value === "published" ? "published" : value === "scheduled" ? "scheduled" : "draft";
}

function parseTagIds(formData: FormData): string[] {
  return formData
    .getAll("tagIds")
    .map((value) => String(value))
    .filter(Boolean);
}

function revalidateBlog(slug?: string) {
  revalidatePath("/");
  revalidatePath("/blog");
  revalidatePath("/admin/blog");
  revalidatePath("/admin/seo");
  revalidatePath("/sitemap.xml");
  if (slug) {
    for (const lang of BLOG_LANGS) revalidatePath(blogArticlePath(slug, lang));
  }
}

/** The extra article details sent by the editor (see lib/blog-meta.ts). */
function parseMeta(formData: FormData) {
  const lang = str(formData, "lang", 5);
  const translations: Record<string, string> = {};
  for (const code of BLOG_LANGS) translations[code] = normalizeSlug(str(formData, `translation_${code}`, 150));
  const questions = formData.getAll("faqQuestion").map((v) => String(v));
  const answers = formData.getAll("faqAnswer").map((v) => String(v));
  return normalizeBlogMeta({
    lang,
    translations,
    authorName: str(formData, "authorName", 120),
    updatedDate: str(formData, "updatedDate", 10),
    faq: questions.map((question, i) => ({ question, answer: answers[i] ?? "" })),
    countrySlug: normalizeSlug(str(formData, "countrySlug", 120)),
    relatedSlugs: formData.getAll("relatedSlugs").map((v) => normalizeSlug(String(v))),
  });
}

/** "Save draft", "Publish" and "Schedule" buttons send intent; older forms send status. */
function parseIntent(formData: FormData): "draft" | "published" | "scheduled" {
  const intent = str(formData, "intent", 20);
  if (intent === "publish") return "published";
  if (intent === "schedule") return "scheduled";
  if (intent === "draft") return "draft";
  return parseStatus(str(formData, "status", 20));
}

export async function saveArticleAction(
  _prev: BlogActionState,
  formData: FormData,
): Promise<BlogActionState> {
  const admin = await requireAdmin("/admin/blog");
  const db = await getDb();

  const id = str(formData, "id", 100) || null;
  const title = str(formData, "title", 200);
  const slugInput = str(formData, "slug", 150);
  const slug = normalizeSlug(slugInput || title);
  const excerpt = str(formData, "excerpt", 500);
  const bodyHtmlRaw = String(formData.get("bodyHtml") ?? "").slice(0, 200_000);
  const bodyHtml = sanitizeBlogHtml(bodyHtmlRaw);
  const bodyText = htmlToText(bodyHtml);
  const intent = parseIntent(formData);
  // An improved version of an article (AI Agent) is saved as a draft first; publishRevision then puts it in place.
  const revision = id ? await getRevision(db, id) : null;
  if (revision && intent === "scheduled") {
    return { error: "A new version of an existing article cannot be scheduled. Use Publish." };
  }
  const status = revision ? "draft" : intent;
  const meta = parseMeta(formData);
  const publishedDate = str(formData, "publishedDate", 10);
  const featuredImage = str(formData, "featuredImage", 500);
  const featuredAlt = str(formData, "featuredAlt", 300);
  const seoTitle = str(formData, "seoTitle", 200);
  const seoDescription = str(formData, "seoDescription", 300);
  const canonicalUrl = str(formData, "canonicalUrl", 500);
  const ogImage = str(formData, "ogImage", 500);
  const robots = str(formData, "robots", 50) || "index, follow";
  const categoryId = str(formData, "categoryId", 100) || null;
  const tagIds = parseTagIds(formData);
  // The editor sends the exact moment (with the admin's time zone) as scheduledAtIso.
  const scheduledAtRaw = str(formData, "scheduledAtIso", 40) || str(formData, "scheduledAt", 40);

  if (!title) return { error: "Title is required." };
  if (!slug || !isValidSlug(slug)) {
    return { error: "Slug is required and may only contain lowercase letters, numbers, and hyphens." };
  }
  if ((isEditorialSlug(slug) || isTravelGuideSlug(slug)) && (!id || (await overrideArticleId(db, slug)) !== id)) {
    return { error: `The slug "${slug}" is used by a built-in editorial article. Choose another slug.` };
  }
  if (!bodyHtml.trim()) return { error: "Article content is required." };
  if (featuredImage && !featuredAlt) {
    return { error: "Alt text is required when a featured image is set." };
  }
  if (canonicalUrl && !isHttpUrl(canonicalUrl)) {
    return { error: "Canonical URL must be an absolute http(s) URL." };
  }
  if (ogImage && !isHttpUrl(ogImage)) {
    return { error: "Open Graph image must be an absolute http(s) URL." };
  }
  let scheduledAt: Date | null = null;
  if (status === "scheduled") {
    if (!scheduledAtRaw) return { error: "A scheduled article requires a future publication date." };
    scheduledAt = new Date(scheduledAtRaw);
    if (Number.isNaN(scheduledAt.getTime())) return { error: "Invalid scheduled publication date." };
    if (scheduledAt.getTime() <= Date.now()) {
      return { error: "Scheduled publication must be in the future." };
    }
  }

  if (meta.countrySlug) {
    const [country] = await db
      .select({ id: destinations.id })
      .from(destinations)
      .where(eq(destinations.slug, meta.countrySlug))
      .limit(1);
    if (!country) return { error: `There is no country page /destinations/${meta.countrySlug}.` };
  }
  const manual = status === "published" ? parsePublishDate(publishedDate) : { date: null };
  if ("error" in manual) return { error: manual.error };
  const manualPublishedAt = manual.date;

  // Slug uniqueness check (exclude the article being edited).
  const existing = await db
    .select({ id: blogArticles.id })
    .from(blogArticles)
    .where(eq(blogArticles.slug, slug))
    .limit(1);
  if (existing.length > 0 && existing[0].id !== id) {
    return { error: `The slug "${slug}" is already in use.` };
  }

  const publishedAt = status === "published" ? manualPublishedAt ?? new Date() : null;

  const common = {
    slug,
    title,
    excerpt,
    bodyHtml,
    bodyText,
    status,
    scheduledAt,
    categoryId,
    featuredImage,
    featuredAlt,
    seoTitle,
    seoDescription,
    canonicalUrl,
    ogImage,
    robots,
    updatedAt: new Date(),
  };

  let articleId = id;
  if (articleId) {
    const [existingArticle] = await db
      .select({ publishedAt: blogArticles.publishedAt, status: blogArticles.status })
      .from(blogArticles)
      .where(eq(blogArticles.id, articleId))
      .limit(1);
    if (!existingArticle) return { error: "Article not found." };
    await db
      .update(blogArticles)
      .set({
        ...common,
        publishedAt:
          status === "published"
            ? (manualPublishedAt && !sameDay(manualPublishedAt, existingArticle.publishedAt) ? manualPublishedAt : null) ??
              existingArticle.publishedAt ??
              publishedAt
            : null,
      })
      .where(eq(blogArticles.id, articleId));
  } else {
    articleId = newId("art");
    await db.insert(blogArticles).values({
      id: articleId,
      ...common,
      publishedAt,
      authorId: admin.id,
      createdAt: new Date(),
    });
  }

  await db.delete(blogArticleTags).where(eq(blogArticleTags.articleId, articleId));
  const validTagIds: string[] = [];
  for (const tagId of tagIds) {
    const [tag] = await db.select({ id: blogTags.id }).from(blogTags).where(eq(blogTags.id, tagId)).limit(1);
    if (tag) validTagIds.push(tag.id);
  }
  if (validTagIds.length > 0) {
    await db.insert(blogArticleTags).values(
      validTagIds.map((tagId) => ({ articleId: articleId!, tagId })),
    );
  }

  await saveBlogMeta(db, articleId, meta);

  if (revision && intent === "published") {
    const published = await publishRevision(db, articleId);
    if (!published.ok) return { error: published.error };
    revalidateBlog(published.slug);
    const sent = await submitToIndexNow([blogArticlePath(published.slug, meta.lang), "/blog"]);
    return { ok: true, id: published.id, slug: published.slug, status: "published", ...(sent ? { indexNow: sent } : {}) };
  }

  revalidateBlog(slug);
  // Newly live (or changed while live): tell Bing through IndexNow.
  const indexNow =
    status === "published" ? await submitToIndexNow([blogArticlePath(slug, meta.lang), "/blog"]) : undefined;
  return { ok: true, id: articleId, slug, status, ...(indexNow ? { indexNow } : {}) };
}

/** Live check used by the editor: is this slug free? */
export async function checkSlugAction(slugInput: string, articleId: string | null): Promise<{ slug: string; ok: boolean; message: string }> {
  await requireAdmin("/admin/blog");
  const slug = normalizeSlug(String(slugInput ?? "").slice(0, 150));
  if (!slug || !isValidSlug(slug)) return { slug, ok: false, message: "Use lowercase letters, numbers and hyphens." };
  const db = await getDb();
  if ((isEditorialSlug(slug) || isTravelGuideSlug(slug)) && (!articleId || (await overrideArticleId(db, slug)) !== articleId)) {
    return { slug, ok: false, message: "A built-in article already uses this address." };
  }
  const rows = await db
    .select({ id: blogArticles.id })
    .from(blogArticles)
    .where(articleId ? and(eq(blogArticles.slug, slug), ne(blogArticles.id, articleId)) : eq(blogArticles.slug, slug))
    .limit(1);
  return rows.length > 0 ? { slug, ok: false, message: "Another article already uses this address." } : { slug, ok: true, message: "This address is free." };
}

/** Adds a tag or category from inside the editor and returns it. */
export async function quickCreateTermAction(
  kind: "tag" | "category",
  nameInput: string,
): Promise<{ ok: true; option: { id: string; name: string } } | { ok: false; error: string }> {
  await requireAdmin("/admin/blog");
  const name = String(nameInput ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  const slug = normalizeSlug(name);
  if (!name || !slug || !isValidSlug(slug)) return { ok: false, error: "Type a name with letters or numbers." };
  const db = await getDb();
  const table = kind === "tag" ? blogTags : blogCategories;
  const [existing] = await db.select({ id: table.id, name: table.name }).from(table).where(eq(table.slug, slug)).limit(1);
  if (existing) return { ok: true, option: existing };
  const id = newId(kind === "tag" ? "tag" : "cat");
  if (kind === "tag") await db.insert(blogTags).values({ id, name, slug });
  else await db.insert(blogCategories).values({ id, name, slug, description: "", sortOrder: 0 });
  revalidateBlog();
  return { ok: true, option: { id, name } };
}

/** Saves an image for an article (Netlify Blobs on Netlify) and returns its address. */
export async function uploadBlogImageAction(formData: FormData): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  await requireAdmin("/admin/blog");
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Choose an image first." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkBlogImage(bytes, file.type);
  if (!check.ok) return check;
  try {
    return { ok: true, url: await saveBlogImage(bytes, check.ext) };
  } catch (error) {
    console.error("Blog image upload failed", error instanceof Error ? error.name : "unknown error");
    return { ok: false, error: "The image could not be saved. Try again." };
  }
}

export type BlogLangOption = BlogLang;

export async function deleteArticleAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/blog");
  const id = str(formData, "id", 100);
  if (!id) return;
  const db = await getDb();
  const [article] = await db
    .select({ slug: blogArticles.slug })
    .from(blogArticles)
    .where(eq(blogArticles.id, id))
    .limit(1);
  if (!article) return;
  await db.delete(blogArticles).where(eq(blogArticles.id, id));
  await deleteBlogMeta(db, id);
  await deleteRevision(db, id);
  revalidateBlog(article.slug);
}

export async function setArticleStatusAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/blog");
  const id = str(formData, "id", 100);
  const target = parseStatus(str(formData, "status", 20));
  if (!id) return;
  const db = await getDb();
  const [article] = await db
    .select({ slug: blogArticles.slug, publishedAt: blogArticles.publishedAt })
    .from(blogArticles)
    .where(eq(blogArticles.id, id))
    .limit(1);
  if (!article) return;
  if (target !== "draft" && (await getRevision(db, id))) {
    const published = await publishRevision(db, id);
    if (!published.ok) redirect(`/admin/blog/${id}/edit?revision=failed`);
    revalidateBlog(published.slug);
    return;
  }
  await db
    .update(blogArticles)
    .set({
      status: target,
      publishedAt: target === "published" ? article.publishedAt ?? new Date() : null,
      scheduledAt: target === "scheduled" ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null,
      updatedAt: new Date(),
    })
    .where(eq(blogArticles.id, id));
  revalidateBlog(article.slug);
}

export async function saveCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/blog");
  const db = await getDb();
  const id = str(formData, "id", 100);
  const name = str(formData, "name", 100);
  const slug = normalizeSlug(str(formData, "slug", 150) || name);
  const description = str(formData, "description", 500);
  const sortOrder = Number(str(formData, "sortOrder", 10) || "0");
  if (!name || !slug || !isValidSlug(slug)) return;

  const existing = await db
    .select({ id: blogCategories.id })
    .from(blogCategories)
    .where(eq(blogCategories.slug, slug))
    .limit(1);
  if (existing.length > 0 && existing[0].id !== id) return;

  if (id) {
    await db
      .update(blogCategories)
      .set({ name, slug, description, sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0, updatedAt: new Date() })
      .where(eq(blogCategories.id, id));
  } else {
    await db.insert(blogCategories).values({
      id: newId("cat"),
      name,
      slug,
      description,
      sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    });
  }
  revalidateBlog();
}

export async function deleteCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/blog");
  const id = str(formData, "id", 100);
  if (!id) return;
  const db = await getDb();
  await db.delete(blogCategories).where(eq(blogCategories.id, id));
  revalidateBlog();
}

export async function saveTagAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/blog");
  const db = await getDb();
  const id = str(formData, "id", 100);
  const name = str(formData, "name", 100);
  const slug = normalizeSlug(str(formData, "slug", 150) || name);
  if (!name || !slug || !isValidSlug(slug)) return;

  const existing = await db
    .select({ id: blogTags.id })
    .from(blogTags)
    .where(eq(blogTags.slug, slug))
    .limit(1);
  if (existing.length > 0 && existing[0].id !== id) return;

  if (id) {
    await db.update(blogTags).set({ name, slug }).where(eq(blogTags.id, id));
  } else {
    await db.insert(blogTags).values({ id: newId("tag"), name, slug });
  }
  revalidateBlog();
}

export async function deleteTagAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/blog");
  const id = str(formData, "id", 100);
  if (!id) return;
  const db = await getDb();
  await db.delete(blogTags).where(eq(blogTags.id, id));
  revalidateBlog();
}

/**
 * Optional "Publish date" (YYYY-MM-DD) for back-dating an article. Today and
 * earlier days are fine; a later day needs Schedule. One day of slack covers
 * time zones ahead of UTC.
 */
function parsePublishDate(value: string): { date: Date | null } | { error: string } {
  if (!value) return { date: null };
  if (!isRealDate(value)) return { error: "Invalid publish date." };
  const date = new Date(`${value}T00:00:00Z`);
  if (date.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    return { error: "A publish date in the future needs Schedule, not Publish." };
  }
  return { date: date.getTime() > Date.now() ? new Date() : date };
}

function sameDay(a: Date, b: Date | null): boolean {
  return Boolean(b) && a.toISOString().slice(0, 10) === b!.toISOString().slice(0, 10);
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
