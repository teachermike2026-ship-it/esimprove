/** Blog editor upgrade (December 2026): /admin/blog/new and the edit page. */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { DatabaseHandle } from "@/lib/db/client";
import { blogArticles, blogCategories, blogTags, destinations, users } from "@/lib/db/schema";
import { createSession } from "@/lib/auth/session";
import { makeTestDb } from "./helpers/db";
import {
  blogArticlePath,
  buildFaqPageJsonLd,
  demoteBodyH1,
  loadBlogMeta,
  normalizeBlogMeta,
} from "@/lib/blog-meta";
import { BLOG_MEDIA_MAX_BYTES, checkBlogImage, isBlogMediaKey } from "@/lib/blog-media";
import { indexNowTarget } from "@/lib/indexnow";
import { buildSitemap } from "@/lib/sitemap";

const mockState = vi.hoisted(() => ({ token: null as string | null }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name.endsWith("_session") && mockState.token ? { name, value: mockState.token } : undefined),
    set: () => undefined,
    delete: () => undefined,
  }),
  headers: async () => new Headers({ "user-agent": "vitest" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

function form(values: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    for (const item of Array.isArray(value) ? value : [value]) data.append(key, item);
  }
  return data;
}

describe("article details (lib/blog-meta)", () => {
  it("keeps only safe values and drops the article's own language from translations", () => {
    const meta = normalizeBlogMeta({
      lang: "es",
      translations: { en: "japan-esim", es: "self", fr: "Bad Slug!", ar: "" },
      faq: [{ question: " Q? ", answer: " A " }, { question: "no answer", answer: "" }],
      countrySlug: "japan",
      relatedSlugs: ["a", "a", "b", "BAD SLUG"],
      updatedDate: "2026-02-30x",
    });
    expect(meta.lang).toBe("es");
    expect(meta.translations).toEqual({ en: "japan-esim" });
    expect(meta.faq).toEqual([{ question: "Q?", answer: "A" }]);
    expect(meta.relatedSlugs).toEqual(["a", "b"]);
    expect(meta.updatedDate).toBe("");
    expect(normalizeBlogMeta(null).lang).toBe("en");
  });

  it("puts each language at its own address", () => {
    expect(blogArticlePath("x", "en")).toBe("/blog/x");
    expect(blogArticlePath("x", "ar")).toBe("/ar/blog/x");
  });

  it("builds FAQPage schema and escapes HTML", () => {
    expect(buildFaqPageJsonLd([])).toBeNull();
    const json = buildFaqPageJsonLd([{ question: "Is it <b>data</b> only?", answer: "Yes." }])!;
    expect(json).not.toContain("<b>");
    const parsed = JSON.parse(json);
    expect(parsed["@type"]).toBe("FAQPage");
    expect(parsed.mainEntity[0].acceptedAnswer.text).toBe("Yes.");
  });

  it("keeps the title as the page's only H1", () => {
    expect(demoteBodyH1('<h1 class="x">A</h1><p>b</p>')).toBe('<h2 class="x">A</h2><p>b</p>');
  });
});

describe("image uploads (lib/blog-media)", () => {
  it("accepts a real image and checks its bytes, not its name", () => {
    expect(checkBlogImage(PNG, "image/png")).toEqual({ ok: true, ext: "png" });
    expect(checkBlogImage(PNG, "image/jpeg").ok).toBe(false);
    expect(checkBlogImage(new TextEncoder().encode("<svg onload=x>"), "image/png").ok).toBe(false);
    expect(checkBlogImage(new Uint8Array(BLOG_MEDIA_MAX_BYTES + 1), "image/png").ok).toBe(false);
  });
  it("serves only the random names it created", () => {
    expect(isBlogMediaKey("0b5a7b9e-1111-4222-8333-944444444444.png")).toBe(true);
    expect(isBlogMediaKey("../secret.png")).toBe(false);
  });
});

describe("IndexNow after publishing (lib/indexnow)", () => {
  const key = { INDEXNOW_KEY: "abcd1234efgh" };
  it("never sends from localhost, previews or without a key", () => {
    expect(indexNowTarget({}, "https://esimprove.com", false)).toBeNull();
    expect(indexNowTarget(key, "http://localhost:3000", false)).toBeNull();
    expect(indexNowTarget(key, "https://deploy-preview-1--x.netlify.app", false)).toBeNull();
    expect(indexNowTarget(key, "https://esimprove.com", true)).toBeNull();
  });
  it("sends for the live https site", () => {
    expect(indexNowTarget(key, "https://esimprove.com", false)).toMatchObject({ host: "esimprove.com" });
  });
});

describe("editor page", () => {
  const source = readFileSync("app/admin/blog/article-form.tsx", "utf8");
  it("has Save draft, Preview, Publish, Schedule and Delete with a confirm step", () => {
    for (const text of ['value="draft"', ">\n                Preview", 'value="publish"', 'value="schedule"', "Yes, delete"]) {
      expect(source).toContain(text);
    }
  });
  it("does not lose typed text on an error (no auto-reset form action)", () => {
    expect(source).not.toMatch(/<form[^>]*\saction=/);
    expect(source).toContain("event.preventDefault()");
  });
  it("shows SEO counters and a Google preview", () => {
    expect(source).toContain("SEO_TITLE_TARGET = 60");
    expect(source).toContain("META_TARGET = 155");
    expect(source).toContain("google-preview");
  });
});

describe("saving from the editor", () => {
  let handle: DatabaseHandle;
  let countrySlug: string;

  beforeAll(async () => {
    handle = await makeTestDb();
    (globalThis as typeof globalThis & { __esimproveDbPromise?: Promise<DatabaseHandle> }).__esimproveDbPromise =
      Promise.resolve(handle);
    const [admin] = await handle.db.select({ id: users.id }).from(users).where(eq(users.email, "admin@demo.local")).limit(1);
    mockState.token = (await createSession(handle.db, admin!.id, { ttlMinutes: 60 })).token;
    const [country] = await handle.db.select({ slug: destinations.slug }).from(destinations).limit(1);
    countrySlug = country!.slug;
  });

  afterAll(async () => {
    const g = globalThis as typeof globalThis & { __esimproveDbPromise?: Promise<DatabaseHandle> };
    delete g.__esimproveDbPromise;
    mockState.token = null;
    await handle.close();
  });

  it("creates tags and categories from inside the editor", async () => {
    const { quickCreateTermAction } = await import("@/app/admin/blog/actions");
    const tag = await quickCreateTermAction("tag", "Asia travel");
    expect(tag.ok).toBe(true);
    const again = await quickCreateTermAction("tag", "asia travel");
    expect(again.ok && tag.ok && again.option.id === tag.option.id).toBe(true);
    const cat = await quickCreateTermAction("category", "Country guides");
    expect(cat.ok).toBe(true);
    expect(await handle.db.select().from(blogTags).where(eq(blogTags.slug, "asia-travel"))).toHaveLength(1);
    expect(await handle.db.select().from(blogCategories).where(eq(blogCategories.slug, "country-guides"))).toHaveLength(1);
    expect((await quickCreateTermAction("tag", "   ")).ok).toBe(false);
  });

  it("publishes a Spanish article with FAQ, country page and translation at /es/blog/…", async () => {
    const { saveArticleAction, checkSlugAction } = await import("@/app/admin/blog/actions");
    const result = await saveArticleAction(
      {},
      form({
        title: "Guía eSIM",
        slug: "guia-esim-prueba",
        bodyHtml: "<p>Hola</p>",
        intent: "publish",
        lang: "es",
        translation_en: "english-version-slug",
        faqQuestion: ["¿Tiene número?", ""],
        faqAnswer: ["No, solo datos.", "ignored"],
        countrySlug,
        relatedSlugs: ["japan-esim-travel-guide"],
        authorName: "Equipo Esimprove",
      }),
    );
    expect(result).toMatchObject({ ok: true, status: "published", slug: "guia-esim-prueba" });
    // Localhost and test runs never contact IndexNow.
    expect(result.indexNow).toBe("skipped");

    const meta = await loadBlogMeta(handle.db, result.id!);
    expect(meta).toMatchObject({
      lang: "es",
      translations: { en: "english-version-slug" },
      faq: [{ question: "¿Tiene número?", answer: "No, solo datos." }],
      countrySlug,
      relatedSlugs: ["japan-esim-travel-guide"],
      authorName: "Equipo Esimprove",
    });

    const sitemap = (await buildSitemap(handle.db)).map((entry) => entry.url);
    expect(sitemap.some((url) => url.endsWith("/es/blog/guia-esim-prueba"))).toBe(true);
    expect(sitemap.some((url) => url.endsWith("/blog/guia-esim-prueba") && !url.includes("/es/"))).toBe(false);

    expect((await checkSlugAction("guia-esim-prueba", null)).ok).toBe(false);
    expect((await checkSlugAction("guia-esim-prueba", result.id!)).ok).toBe(true);
    expect((await checkSlugAction("brand-new-slug", null)).ok).toBe(true);
  });

  it("rejects a country page that does not exist and a future publish date", async () => {
    const { saveArticleAction } = await import("@/app/admin/blog/actions");
    const noCountry = await saveArticleAction({}, form({ title: "A", slug: "a-country", bodyHtml: "<p>x</p>", intent: "draft", countrySlug: "atlantis" }));
    expect(noCountry.error).toContain("/destinations/atlantis");
    const future = await saveArticleAction({}, form({ title: "B", slug: "b-future", bodyHtml: "<p>x</p>", intent: "publish", publishedDate: "2099-01-01" }));
    expect(future.error).toContain("Schedule");
  });

  it("back-dates with a publish date, and schedules with the exact moment from the browser", async () => {
    const { saveArticleAction } = await import("@/app/admin/blog/actions");
    const old = await saveArticleAction({}, form({ title: "Old", slug: "old-one", bodyHtml: "<p>x</p>", intent: "publish", publishedDate: "2025-03-04" }));
    const [row] = await handle.db.select().from(blogArticles).where(eq(blogArticles.id, old.id!));
    expect(row!.publishedAt?.toISOString().slice(0, 10)).toBe("2025-03-04");

    const when = new Date(Date.now() + 3 * 86_400_000);
    when.setUTCSeconds(0, 0);
    const scheduled = await saveArticleAction(
      {},
      form({ title: "Later", slug: "later-one", bodyHtml: "<p>x</p>", intent: "schedule", scheduledAtIso: when.toISOString() }),
    );
    expect(scheduled.status).toBe("scheduled");
    const [later] = await handle.db.select().from(blogArticles).where(eq(blogArticles.id, scheduled.id!));
    expect(later!.scheduledAt?.toISOString()).toBe(when.toISOString());
  });

  it("deletes the article's details with the article", async () => {
    const { saveArticleAction, deleteArticleAction } = await import("@/app/admin/blog/actions");
    const created = await saveArticleAction({}, form({ title: "Gone", slug: "gone-soon", bodyHtml: "<p>x</p>", intent: "draft", authorName: "X" }));
    await deleteArticleAction(form({ id: created.id! }));
    expect(await handle.db.select().from(blogArticles).where(eq(blogArticles.id, created.id!))).toHaveLength(0);
    expect((await loadBlogMeta(handle.db, created.id!)).authorName).toBe("");
  });
});
