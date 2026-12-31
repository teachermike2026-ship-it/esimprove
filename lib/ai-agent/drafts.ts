/**
 * Saves the agent's articles. Always as a draft: nothing in this file (or in
 * lib/ai-agent) publishes. Only the admin's own Publish button does, through
 * publishRevision() for an improved article.
 */
import { eq, inArray } from "drizzle-orm";
import type { Database, DatabaseExecutor } from "@/lib/db/client";
import { blogArticles, systemSettings, users } from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import { siteUrl } from "@/lib/config";
import { articleImagePath } from "@/lib/editorial";
import { splitLocalePath } from "@/lib/i18n/config";
import { overrideArticleId, saveOverride } from "@/lib/blog-overrides";
import { htmlToText, isValidSlug, normalizeSlug, sanitizeBlogHtml } from "@/lib/sanitize";
import { demoteBodyH1, EMPTY_BLOG_META, loadBlogMeta, saveBlogMeta } from "@/lib/blog-meta";
import { saveBlogImage } from "@/lib/blog-media";
import type { AgentArticle } from "./claude";
import { drawPicture, MAX_PICTURES, pictureAlt, placeFigure, readPicture, type AgentPicture } from "./pictures";
import { isBuiltInSlug, loadSiteContent, type SiteContent, type SourceArticle } from "./content";

const REVISION_PREFIX = "ai-agent-revision:";

/** Says that a draft is a new version of an article that already has an address. */
export interface ArticleRevision {
  sourceRef: string;
  sourceSlug: string;
  sourceTitle: string;
  /** Last change of the old article when this version was made; "" when it no longer matters. */
  sourceUpdatedAt: string;
  /** "improved" = waiting to replace; "previous" = the old text, kept so it can be put back. */
  kind: "improved" | "previous";
}

export async function getRevision(db: DatabaseExecutor, draftId: string): Promise<ArticleRevision | null> {
  const [row] = await db
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(eq(systemSettings.key, `${REVISION_PREFIX}${draftId}`))
    .limit(1);
  return row ? (row.value as unknown as ArticleRevision) : null;
}

export async function listRevisions(db: Database, draftIds: string[]): Promise<Map<string, ArticleRevision>> {
  if (draftIds.length === 0) return new Map();
  const rows = await db
    .select({ key: systemSettings.key, value: systemSettings.value })
    .from(systemSettings)
    .where(inArray(systemSettings.key, draftIds.map((id) => `${REVISION_PREFIX}${id}`)));
  return new Map(rows.map((row) => [row.key.slice(REVISION_PREFIX.length), row.value as unknown as ArticleRevision]));
}

export async function deleteRevision(db: DatabaseExecutor, draftId: string): Promise<void> {
  await db.delete(systemSettings).where(eq(systemSettings.key, `${REVISION_PREFIX}${draftId}`));
}

async function saveRevision(db: DatabaseExecutor, draftId: string, revision: ArticleRevision): Promise<void> {
  await deleteRevision(db, draftId);
  await db.insert(systemSettings).values({ id: newId("sysset"), key: `${REVISION_PREFIX}${draftId}`, value: { ...revision } });
}

const unescapeAttr = (value: string) => value.replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/** The page part of a link to this site ("/plans"), or null for a link to another site. */
export function internalPath(href: string): string | null {
  const base = siteUrl.replace(/\/+$/, "");
  const value = unescapeAttr(href.trim());
  const local = value.startsWith(`${base}/`) ? value.slice(base.length) : value === base ? "/" : value;
  if (!local.startsWith("/") || local.startsWith("//")) return null;
  const path = local.split(/[?#]/)[0]!.replace(/\/+$/, "");
  return path || "/";
}

export function linksIn(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((match) => match[1] ?? match[2] ?? "");
}

/** Removes every link that is not a real page of the site (or an outside link the old article already had). */
export function keepAllowedLinks(html: string, paths: Set<string>, outside: Set<string>): { html: string; removed: number } {
  let removed = 0;
  const out = html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (whole, attrs: string, label: string) => {
    const href = linksIn(`<a ${attrs}>`)[0] ?? "";
    const path = internalPath(href);
    if (path ? paths.has(path) || paths.has(splitLocalePath(path).pathname) : outside.has(unescapeAttr(href))) return whole;
    removed += 1;
    return label;
  });
  return { html: out, removed };
}

export const PRICE_PATTERN = /(?:[$€£]\s?\d|\b\d+(?:[.,]\d+)?\s?(?:USD|EUR|GBP|dollars|euros)\b)/i;

/** The shop has no signal data, so a sentence that rates the signal somewhere is a guess. */
const SIGNAL_CLAIM = /\b(?:good|strong|reliable|solid|excellent|great|weak|weaker|patchy|poor|no|full) (?:mobile |4G |5G |phone )*(?:signal|coverage|reception)\b|\b(?:signal|coverage|reception) (?:is|are|gets?) (?:usually |generally |very )*(?:good|strong|reliable|solid|excellent|great|weak|weaker|patchy|poor|thin|thinner)\b/i;

async function freeSlug(db: Database, wanted: string): Promise<string> {
  const base = (isValidSlug(wanted) ? wanted : "travel-esim-guide").slice(0, 90).replace(/-+$/, "");
  for (let n = 1; ; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (isBuiltInSlug(slug)) continue;
    const [taken] = await db.select({ id: blogArticles.id }).from(blogArticles).where(eq(blogArticles.slug, slug)).limit(1);
    if (!taken) return slug;
  }
}

/** The admin who asked; if that account is gone, any administrator. */
async function authorFor(db: Database, actorId: string): Promise<string> {
  const [actor] = await db.select({ id: users.id }).from(users).where(eq(users.id, actorId)).limit(1);
  if (actor) return actor.id;
  const [admin] = await db.select({ id: users.id }).from(users).where(inArray(users.role, ["super_admin", "admin"])).limit(1);
  if (!admin) throw new Error("No administrator account to save the draft for.");
  return admin.id;
}

export interface SavedDraft {
  id: string;
  title: string;
  /** Things to look at before publishing. */
  notes: string[];
}

/** Draws the pictures and puts them into the text. A picture that fails is left out; the article is never lost for it. */
async function addPictures(html: string, pictures: AgentPicture[], rtl: boolean, notes: string[]): Promise<string> {
  let body = html;
  let added = 0;
  let left = 0;
  for (const item of pictures.slice(0, MAX_PICTURES)) {
    const picture = readPicture(item);
    const alt = picture ? pictureAlt(picture) : "";
    // Words in a picture cannot be corrected in the editor, so doubtful ones are not drawn.
    if (!picture || PRICE_PATTERN.test(alt) || SIGNAL_CLAIM.test(alt)) {
      left += 1;
      continue;
    }
    try {
      const { svg, width, height } = drawPicture(picture, rtl);
      const src = await saveBlogImage(new TextEncoder().encode(svg), "svg");
      // Without these signs the text stays the same however often the editor saves it.
      const altText = alt.replace(/[&"<>]/g, " ").replace(/\s+/g, " ");
      body = placeFigure(body, picture.afterHeading, `<figure class="blog-diagram"><img src="${src}" alt="${altText}" width="${width}" height="${height}" loading="lazy"></figure>`);
      added += 1;
    } catch (error) {
      console.error("AI agent picture could not be saved", error instanceof Error ? error.name : "unknown error");
      left += 1;
    }
  }
  if (added) notes.push(`Added ${added} drawn picture(s). Read the words in them too: to remove one, delete it in the editor.`);
  if (left) notes.push(`${left} picture(s) were left out because they could not be drawn well or had a doubtful claim.`);
  return body;
}

const clean = (value: string, max: number) => htmlToText(value).slice(0, max).trim();

export async function saveAgentDraft(
  db: Database,
  article: AgentArticle,
  options: { actorId: string; countrySlug?: string; source?: SourceArticle; content?: SiteContent },
): Promise<SavedDraft> {
  const content = options.content ?? (await loadSiteContent(db));
  const { source } = options;
  const notes: string[] = [];

  const title = clean(article.title, 200);
  const outside = new Set((source ? linksIn(source.html) : []).map(unescapeAttr).filter((href) => /^https?:\/\//i.test(href)));
  const links = keepAllowedLinks(demoteBodyH1(sanitizeBlogHtml(article.bodyHtml.slice(0, 200_000))), content.paths, outside);
  let bodyHtml = links.html.trim();
  if (!title || !htmlToText(bodyHtml)) throw new Error("Claude's answer had no title or no text.");
  if (links.removed) notes.push(`Removed ${links.removed} link(s) to pages that do not exist or to other websites.`);

  // Claude sometimes returns the whole path ("/destinations/hungary").
  const named = normalizeSlug(article.countrySlug.split("/").filter(Boolean).at(-1) ?? "");
  const wanted = options.countrySlug || source?.countrySlug || named;
  const country = content.destinations.find((item) => item.slug === wanted);
  if (country && !linksIn(bodyHtml).some((href) => internalPath(href) === `/destinations/${country.slug}`)) {
    if (!source || source.lang === "en") {
      bodyHtml += `<p>See <a href="/destinations/${country.slug}">${country.name.replace(/&/g, "&amp;").replace(/</g, "&lt;")} eSIM plans</a> for current data sizes and prices.</p>`;
      notes.push("Added the missing link to the country page.");
    } else {
      notes.push(`The text does not link to /destinations/${country.slug}. Add the link before you publish.`);
    }
  }
  const faq = article.faq.map((item) => ({ question: clean(item.question, 300), answer: clean(item.answer, 2000) }));
  const bodyText = htmlToText(bodyHtml);
  const words = bodyText.split(/\s+/).filter(Boolean).length;
  if (PRICE_PATTERN.test([title, article.excerpt, article.metaDescription, bodyText, ...faq.flatMap((f) => [f.question, f.answer])].join(" "))) {
    notes.push("The text mentions a price. Check it or remove it: prices change.");
  }
  const signal = SIGNAL_CLAIM.exec(bodyText)?.[0];
  if (signal) notes.push(`The text rates the signal ("${signal}"). The shop has no signal data: check it or remove it.`);
  if (words < 600) notes.push(`The article is short (${words} words).`);
  if (!country) notes.push("No country page is chosen. Pick one in the editor if the article is about a country.");
  notes.push("Read the facts before you publish: the agent can make mistakes.");

  bodyHtml = await addPictures(bodyHtml, article.pictures ?? [], source?.lang === "ar", notes);

  const authorId = await authorFor(db, options.actorId);
  const slug = await freeSlug(db, source ? `${source.slug.slice(0, 80)}-improved` : normalizeSlug(article.slug || title));
  const [old] = source?.ref.startsWith("cms:")
    ? await db.select().from(blogArticles).where(eq(blogArticles.id, source.ref.slice(4))).limit(1)
    : [];
  const id = newId("art");
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.insert(blogArticles).values({
      id,
      slug,
      title,
      excerpt: clean(article.excerpt, 500),
      bodyHtml,
      bodyText,
      status: "draft",
      publishedAt: null,
      scheduledAt: null,
      authorId,
      categoryId: old?.categoryId ?? null,
      featuredImage: old?.featuredImage ?? "",
      featuredAlt: old?.featuredAlt ?? "",
      canonicalUrl: old?.canonicalUrl ?? "",
      seoTitle: clean(article.seoTitle, 200),
      seoDescription: clean(article.metaDescription, 300),
      ogImage: old ? old.ogImage : source ? `${siteUrl.replace(/\/+$/, "")}${articleImagePath(source.slug)}` : "",
      robots: old?.robots ?? "index, follow",
      createdAt: now,
      updatedAt: now,
    });
    const oldMeta = source?.ref.startsWith("cms:") ? await loadBlogMeta(tx as Database, source.ref.slice(4)) : EMPTY_BLOG_META;
    await saveBlogMeta(tx as Database, id, { ...oldMeta, lang: source?.lang ?? "en", faq, countrySlug: country?.slug ?? "", updatedDate: "" });
    if (source) {
      await saveRevision(tx, id, {
        sourceRef: source.ref,
        sourceSlug: source.slug,
        sourceTitle: source.title,
        sourceUpdatedAt: source.updatedAt.toISOString(),
        kind: "improved",
      });
    }
  });
  return { id, title, notes };
}

export type PublishRevisionResult = { ok: true; id: string; slug: string } | { ok: false; error: string };

/**
 * The admin pressed Publish on an improved version.
 *
 * - Old article written in the admin: its text is swapped with the draft's, so
 *   the address and publish date stay, and the draft now holds the old text. Publishing that draft puts the old text back.
 * - Built-in article: the draft goes live at the built-in article's address.
 *   Unpublishing or deleting it brings the built-in article back.
 */
export async function publishRevision(db: Database, draftId: string): Promise<PublishRevisionResult> {
  return db.transaction(async (tx): Promise<PublishRevisionResult> => {
    const revision = await getRevision(tx, draftId);
    const [draft] = await tx.select().from(blogArticles).where(eq(blogArticles.id, draftId)).for("update");
    if (!revision || !draft) return { ok: false, error: "This improved version no longer exists." };
    const now = new Date();
    const [target] = await tx
      .select()
      .from(blogArticles)
      .where(revision.sourceRef.startsWith("cms:") ? eq(blogArticles.id, revision.sourceRef.slice(4)) : eq(blogArticles.slug, revision.sourceSlug))
      .for("update");

    if (!target) {
      if (revision.sourceRef.startsWith("cms:")) {
        return { ok: false, error: "The old article was deleted. Copy the text into a new article if you still want it." };
      }
      await tx
        .update(blogArticles)
        .set({ slug: revision.sourceSlug, status: "published", publishedAt: now, scheduledAt: null, updatedAt: now })
        .where(eq(blogArticles.id, draftId));
      await saveOverride(tx, revision.sourceSlug, draftId);
      await deleteRevision(tx, draftId);
      return { ok: true, id: draftId, slug: revision.sourceSlug };
    }

    // A built-in article's address can only be held by its earlier replacement.
    const builtIn = revision.sourceRef.startsWith("builtin:");
    if (builtIn && (await overrideArticleId(tx, revision.sourceSlug)) !== target.id) {
      return { ok: false, error: "Another article already uses this address." };
    }
    if (revision.kind === "improved" && !(builtIn && target.status !== "published") && target.updatedAt.toISOString() !== revision.sourceUpdatedAt) {
      return {
        ok: false,
        error: "The old article was changed after this version was made. Run “Improve” again so your changes are not lost.",
      };
    }
    const content = (row: typeof draft) => ({
      title: row.title,
      excerpt: row.excerpt,
      bodyHtml: row.bodyHtml,
      bodyText: row.bodyText,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      categoryId: row.categoryId,
      featuredImage: row.featuredImage,
      featuredAlt: row.featuredAlt,
      canonicalUrl: row.canonicalUrl,
      ogImage: row.ogImage,
      robots: row.robots,
    });
    const [draftMeta, targetMeta] = [await loadBlogMeta(tx as Database, draftId), await loadBlogMeta(tx as Database, target.id)];
    await tx
      .update(blogArticles)
      .set({ ...content(draft), status: "published", publishedAt: target.publishedAt ?? now, scheduledAt: null, updatedAt: now })
      .where(eq(blogArticles.id, target.id));
    await tx.update(blogArticles).set({ ...content(target), status: "draft", publishedAt: null, scheduledAt: null, updatedAt: now }).where(eq(blogArticles.id, draftId));
    await saveBlogMeta(tx as Database, target.id, draftMeta);
    await saveBlogMeta(tx as Database, draftId, targetMeta);
    await saveRevision(tx, draftId, {
      sourceRef: `cms:${target.id}`,
      sourceSlug: target.slug,
      sourceTitle: draft.title,
      sourceUpdatedAt: "",
      kind: "previous",
    });
    return { ok: true, id: target.id, slug: target.slug };
  });
}
