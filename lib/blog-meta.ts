import { eq, like } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { systemSettings } from "@/lib/db/schema";
import { newId } from "@/lib/ids";

/**
 * Extra details for an admin-written blog article: language and translations,
 * author shown on the page, dates, FAQ, the related country page and hand-picked
 * related articles.
 *
 * They are kept in the existing `system_settings` table (one row per article,
 * key `blog-meta:<articleId>`), so this needs no database migration.
 */
export const BLOG_LANGS = ["en", "es", "fr", "ar"] as const;
export type BlogLang = (typeof BLOG_LANGS)[number];

export type BlogFaqItem = { question: string; answer: string };

export type BlogArticleMeta = {
  lang: BlogLang;
  /** Slugs of the same article in the other languages. */
  translations: Partial<Record<BlogLang, string>>;
  /** Author shown on the page; empty means "ESIMPROVE Editorial Team". */
  authorName: string;
  /** Date shown as "updated"; empty means the last save. ISO date (YYYY-MM-DD). */
  updatedDate: string;
  faq: BlogFaqItem[];
  /** Destination slug, e.g. "japan" for /destinations/japan. */
  countrySlug: string;
  /** Up to 6 article slugs shown under "Related articles". */
  relatedSlugs: string[];
};

export const EMPTY_BLOG_META: BlogArticleMeta = {
  lang: "en",
  translations: {},
  authorName: "",
  updatedDate: "",
  faq: [],
  countrySlug: "",
  relatedSlugs: [],
};

const KEY_PREFIX = "blog-meta:";
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** YYYY-MM-DD that is a real calendar day (not 30 February). */
export function isRealDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function slug(value: unknown): string {
  const v = text(value, 120).toLowerCase();
  return SLUG.test(v) ? v : "";
}

/** Turns any stored or submitted value into a safe, complete meta object. */
export function normalizeBlogMeta(raw: unknown): BlogArticleMeta {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const lang = BLOG_LANGS.includes(input.lang as BlogLang) ? (input.lang as BlogLang) : "en";
  const translationsIn = (input.translations && typeof input.translations === "object" ? input.translations : {}) as Record<string, unknown>;
  const translations: Partial<Record<BlogLang, string>> = {};
  for (const code of BLOG_LANGS) {
    if (code === lang) continue;
    const value = slug(translationsIn[code]);
    if (value) translations[code] = value;
  }
  const faqIn = Array.isArray(input.faq) ? input.faq : [];
  const faq = faqIn
    .map((item) => {
      const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return { question: text(row.question, 300), answer: text(row.answer, 2000) };
    })
    .filter((item) => item.question && item.answer)
    .slice(0, 20);
  const related = (Array.isArray(input.relatedSlugs) ? input.relatedSlugs : []).map(slug).filter(Boolean);
  const updatedDate = typeof input.updatedDate === "string" ? input.updatedDate.trim() : "";
  return {
    lang,
    translations,
    authorName: text(input.authorName, 120),
    updatedDate: isRealDate(updatedDate) ? updatedDate : "",
    faq,
    countrySlug: slug(input.countrySlug),
    relatedSlugs: [...new Set(related)].slice(0, 6),
  };
}

export async function loadBlogMeta(db: Database, articleId: string): Promise<BlogArticleMeta> {
  const [row] = await db
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(eq(systemSettings.key, `${KEY_PREFIX}${articleId}`))
    .limit(1);
  return normalizeBlogMeta(row?.value);
}

/** Meta for every article that has some, by article id. */
export async function loadAllBlogMeta(db: Database): Promise<Map<string, BlogArticleMeta>> {
  const rows = await db
    .select({ key: systemSettings.key, value: systemSettings.value })
    .from(systemSettings)
    .where(like(systemSettings.key, `${KEY_PREFIX}%`));
  return new Map(rows.map((row) => [row.key.slice(KEY_PREFIX.length), normalizeBlogMeta(row.value)]));
}

export async function saveBlogMeta(db: Database, articleId: string, meta: BlogArticleMeta): Promise<void> {
  const key = `${KEY_PREFIX}${articleId}`;
  const value = normalizeBlogMeta(meta) as unknown as Record<string, unknown>;
  const now = new Date();
  const [existing] = await db.select({ id: systemSettings.id }).from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
  if (existing) {
    await db.update(systemSettings).set({ value, updatedAt: now }).where(eq(systemSettings.key, key));
  } else {
    await db.insert(systemSettings).values({ id: newId("sysset"), key, value, updatedAt: now });
  }
}

export async function deleteBlogMeta(db: Database, articleId: string): Promise<void> {
  await db.delete(systemSettings).where(eq(systemSettings.key, `${KEY_PREFIX}${articleId}`));
}

/** Path of an article in its own language: /blog/x (English) or /es/blog/x. */
export function blogArticlePath(slugValue: string, lang: BlogLang): string {
  return lang === "en" ? `/blog/${slugValue}` : `/${lang}/blog/${slugValue}`;
}

/** schema.org FAQPage for the article's questions, or null when there are none. */
export function buildFaqPageJsonLd(faq: BlogFaqItem[]): string | null {
  if (faq.length === 0) return null;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  }).replace(/</g, "\\u003c");
}

/** The article body must not carry its own H1: the page H1 is the title. */
export function demoteBodyH1(html: string): string {
  return html.replace(/<h1(\s[^>]*)?>/gi, "<h2$1>").replace(/<\/h1>/gi, "</h2>");
}
