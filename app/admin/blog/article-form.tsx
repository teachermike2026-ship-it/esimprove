"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { BlogArticleWithRelations } from "@/lib/blog";
import { BLOG_LANGS, type BlogArticleMeta, type BlogFaqItem, type BlogLang } from "@/lib/blog-meta";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { ArticleArt } from "@/components/blog/article-art";
import { coverArt } from "@/lib/editorial/cover-art";
import {
  checkSlugAction,
  deleteArticleAction,
  quickCreateTermAction,
  saveArticleAction,
  uploadBlogImageAction,
  type BlogActionState,
} from "./actions";

type Option = { id: string; name: string };
type SlugOption = { slug: string; name: string };

const LANG_NAMES: Record<BlogLang, string> = { en: "English", es: "Spanish", fr: "French", ar: "Arabic" };
const SEO_TITLE_TARGET = 60;
const META_TARGET = 155;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100);
}

/** "YYYY-MM-DDTHH:mm" in the admin's own time zone, for datetime-local inputs. */
function toLocalInput(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Counter({ value, target, min }: { value: string; target: number; min: number }) {
  const n = value.length;
  const long = n > target + 5;
  const short = n > 0 && n < min;
  const tone = n === 0 ? "" : long ? " is-long" : short ? " is-short" : " is-ok";
  const hint = n === 0 ? "" : long ? " · too long, Google will cut it" : short ? " · a bit short" : " · good length";
  return (
    <span className={`seo-counter${tone}`} aria-live="polite">
      {n} / about {target}
      {hint}
    </span>
  );
}

function cut(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

/** Strips scripts and inline handlers before showing the admin's own HTML in the preview. */
function previewHtml(html: string): string {
  if (typeof window === "undefined") return "";
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,form").forEach((node) => node.remove());
  doc.querySelectorAll("*").forEach((node) => {
    for (const attr of [...node.attributes]) {
      if (attr.name.startsWith("on") || /^\s*javascript:/i.test(attr.value)) node.removeAttribute(attr.name);
    }
  });
  doc.querySelectorAll("h1").forEach((node) => {
    const h2 = doc.createElement("h2");
    h2.innerHTML = node.innerHTML;
    node.replaceWith(h2);
  });
  return doc.body.firstElementChild?.innerHTML ?? "";
}

function TermAdder({ kind, empty, onCreated }: { kind: "tag" | "category"; empty: boolean; onCreated: (option: Option) => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const label = kind === "tag" ? "New tag" : "New category";
  const add = () =>
    start(async () => {
      setError("");
      const result = await quickCreateTermAction(kind, name);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onCreated(result.option);
      setName("");
    });
  return (
    <div className="term-add">
      <div className="term-add-row">
        <input
          type="text"
          aria-label={label}
          placeholder={label}
          value={name}
          maxLength={100}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (name.trim()) add();
            }
          }}
        />
        <button type="button" className="btn btn-secondary" disabled={pending || !name.trim()} onClick={add}>
          {pending ? "Adding…" : "Add"}
        </button>
      </div>
      {error ? <p className="field-error small">{error}</p> : null}
      {empty ? <p className="muted small">None yet: type a name and press Add.</p> : null}
    </div>
  );
}

export function ArticleForm({
  article,
  meta,
  categories: initialCategories,
  tags: initialTags,
  destinations,
  articles,
  justSaved,
}: {
  article?: BlogArticleWithRelations | null;
  meta?: BlogArticleMeta;
  categories: Option[];
  tags: Option[];
  destinations: SlugOption[];
  articles: SlugOption[];
  justSaved?: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<BlogActionState>({});
  const [pending, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();

  const [title, setTitle] = useState(article?.title ?? "");
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(article?.slug));
  const [slugCheck, setSlugCheck] = useState<{ slug: string; ok: boolean; message: string } | null>(null);
  const [excerpt, setExcerpt] = useState(article?.excerpt ?? "");
  const [body, setBody] = useState(article?.bodyHtml ?? "");
  const [categories, setCategories] = useState(initialCategories);
  const [categoryId, setCategoryId] = useState(article?.categoryId ?? "");
  const [tags, setTags] = useState(initialTags);
  const [selectedTags, setSelectedTags] = useState<string[]>(article?.tags.map((tag) => tag.id) ?? []);
  const [featuredImage, setFeaturedImage] = useState(article?.featuredImage ?? "");
  const [featuredAlt, setFeaturedAlt] = useState(article?.featuredAlt ?? "");
  const [ogImage, setOgImage] = useState(article?.ogImage ?? "");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [seoTitle, setSeoTitle] = useState(article?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(article?.seoDescription ?? "");
  const [lang, setLang] = useState<BlogLang>(meta?.lang ?? "en");
  const [faq, setFaq] = useState<BlogFaqItem[]>(meta?.faq ?? []);
  const [relatedSlugs, setRelatedSlugs] = useState<string[]>(meta?.relatedSlugs ?? []);
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [showSchedule, setShowSchedule] = useState(article?.status === "scheduled");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  // Buttons work only once the page has loaded its script; before that a click
  // would make the browser send the form itself.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once after load
    setReady(true);
  }, []);
  const busy = pending || !ready;

  const effectiveSlug = slugTouched ? slug : slugify(title);
  const status = article?.status ?? "draft";
  const shownTitle = seoTitle || title;
  const shownDescription = seoDescription || excerpt;
  const urlPrefix = lang === "en" ? "/blog/" : `/${lang}/blog/`;
  const articleId = article?.id ?? null;

  // Local time only exists in the browser: fill the schedule field after load.
  const scheduledAt = article?.scheduledAt ? new Date(article.scheduledAt).toISOString() : "";
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only time zone
    setScheduledLocal(toLocalInput(scheduledAt));
  }, [scheduledAt]);

  // Check the address is free while typing (short pause first).
  useEffect(() => {
    if (!effectiveSlug) return;
    const timer = window.setTimeout(async () => {
      setSlugCheck(await checkSlugAction(effectiveSlug, articleId));
    }, 450);
    return () => window.clearTimeout(timer);
  }, [effectiveSlug, articleId]);
  const slugStatus = effectiveSlug && slugCheck?.slug === effectiveSlug ? slugCheck : null;

  // Esc closes the preview.
  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [previewOpen]);

  function submit(event: FormEvent<HTMLFormElement>) {
    // Sent by hand (not <form action>) so the fields keep what was typed when
    // the server answers with an error.
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const data = new FormData(event.currentTarget, submitter);
    if (data.get("intent") === "schedule") {
      if (!scheduledLocal) {
        setShowSchedule(true);
        setState({ error: "Pick the date and time to publish, then press Schedule again." });
        return;
      }
      data.set("scheduledAtIso", new Date(scheduledLocal).toISOString());
      data.set("scheduledAt", scheduledLocal);
    }
    startSaving(async () => {
      const result = await saveArticleAction({}, data);
      setState(result);
      if (result.ok && result.id) {
        const query = `saved=${result.status ?? "draft"}${result.indexNow ? `&indexnow=${encodeURIComponent(result.indexNow)}` : ""}`;
        const target = `/admin/blog/${result.id}/edit?${query}`;
        if (article) router.replace(target, { scroll: false });
        else router.push(target);
        router.refresh();
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  async function uploadFeatured(file: File) {
    setUploading(true);
    setUploadError("");
    const data = new FormData();
    data.set("file", file);
    const result = await uploadBlogImageAction(data);
    setUploading(false);
    if (result.ok) setFeaturedImage(result.url);
    else setUploadError(result.error);
  }

  const savedMessage =
    justSaved === "published"
      ? "Published. The article is live on the blog and in sitemap.xml."
      : justSaved === "scheduled"
        ? "Scheduled. It goes live at the chosen time."
        : justSaved === "draft"
          ? "Draft saved. It is not public."
          : "";

  return (
    <form className="blog-editor" method="post" onSubmit={submit}>
      {article ? <input type="hidden" name="id" value={article.id} /> : null}
      <input type="hidden" name="status" value={status} />

      {state.error ? (
        <div className="alert alert-error" role="alert">
          {state.error}
        </div>
      ) : savedMessage ? (
        <div className="alert alert-ok" role="status">
          {savedMessage}
        </div>
      ) : null}

      <div className="blog-editor-grid">
        <div className="blog-editor-main">
          <section className="card blog-editor-card">
            <div className="field">
              <label htmlFor="article-title">Title (the page H1)</label>
              <input
                id="article-title"
                className="blog-title-input"
                name="title"
                type="text"
                required
                maxLength={200}
                value={title}
                placeholder="e.g. Japan eSIM: what to buy before you fly"
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="article-slug">Web address (slug)</label>
              <div className="slug-row">
                <span className="slug-prefix">{urlPrefix}</span>
                <input
                  id="article-slug"
                  name="slug"
                  type="text"
                  required
                  maxLength={100}
                  pattern="[a-z0-9\-]+"
                  value={effectiveSlug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"));
                  }}
                  aria-describedby="slug-help"
                />
                {slugTouched ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setSlugTouched(false);
                      setSlug("");
                    }}
                  >
                    From title
                  </button>
                ) : null}
              </div>
              <p id="slug-help" className={`small ${slugStatus ? (slugStatus.ok ? "field-ok" : "field-error") : "muted"}`} aria-live="polite">
                {slugStatus ? slugStatus.message : "Filled from the title. You can change it."}
              </p>
            </div>
            <div className="field">
              <label htmlFor="article-excerpt">Excerpt (short summary on the blog list)</label>
              <textarea id="article-excerpt" name="excerpt" rows={3} maxLength={500} value={excerpt} onChange={(event) => setExcerpt(event.target.value)} />
            </div>
            <div className="field">
              <span className="field-label" id="article-body-label">
                Content
              </span>
              <RichTextEditor name="bodyHtml" initialHtml={article?.bodyHtml ?? ""} onChange={setBody} labelId="article-body-label" />
            </div>
          </section>

          <section className="card blog-editor-card">
            <div className="blog-card-head">
              <h2>FAQ</h2>
              <p className="muted small">Shown at the end of the article and sent to Google as FAQ data.</p>
            </div>
            {faq.length === 0 ? <p className="muted small">No questions yet.</p> : null}
            {faq.map((item, index) => (
              <div className="faq-row" key={index}>
                <div className="field">
                  <label htmlFor={`faq-q-${index}`}>Question {index + 1}</label>
                  <input
                    id={`faq-q-${index}`}
                    name="faqQuestion"
                    type="text"
                    maxLength={300}
                    value={item.question}
                    onChange={(event) => setFaq(faq.map((row, i) => (i === index ? { ...row, question: event.target.value } : row)))}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`faq-a-${index}`}>Answer</label>
                  <textarea
                    id={`faq-a-${index}`}
                    name="faqAnswer"
                    rows={3}
                    maxLength={2000}
                    value={item.answer}
                    onChange={(event) => setFaq(faq.map((row, i) => (i === index ? { ...row, answer: event.target.value } : row)))}
                  />
                </div>
                <button type="button" className="link-button danger-link" onClick={() => setFaq(faq.filter((_, i) => i !== index))}>
                  Remove question
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-secondary" disabled={faq.length >= 20} onClick={() => setFaq([...faq, { question: "", answer: "" }])}>
              + Add question
            </button>
          </section>

          <section className="card blog-editor-card">
            <div className="blog-card-head">
              <h2>Search engines (SEO)</h2>
            </div>
            <div className="field">
              <div className="label-row">
                <label htmlFor="article-seoTitle">SEO title</label>
                <Counter value={shownTitle} target={SEO_TITLE_TARGET} min={30} />
              </div>
              <input
                id="article-seoTitle"
                name="seoTitle"
                type="text"
                maxLength={200}
                value={seoTitle}
                placeholder={title || "Empty = the title"}
                onChange={(event) => setSeoTitle(event.target.value)}
              />
            </div>
            <div className="field">
              <div className="label-row">
                <label htmlFor="article-seoDescription">Meta description</label>
                <Counter value={shownDescription} target={META_TARGET} min={70} />
              </div>
              <textarea
                id="article-seoDescription"
                name="seoDescription"
                rows={3}
                maxLength={300}
                value={seoDescription}
                placeholder={excerpt || "Empty = the excerpt"}
                onChange={(event) => setSeoDescription(event.target.value)}
              />
            </div>
            <div className="google-preview" aria-label="Google preview">
              <p className="google-preview-label">Google preview</p>
              <p className="google-preview-url">
                esimprove.com › {lang === "en" ? "" : `${lang} › `}blog › {effectiveSlug || "your-article"}
              </p>
              <p className="google-preview-title">{cut(`${shownTitle || "Your article title"} | Esimprove`, 62)}</p>
              <p className="google-preview-text">{cut(shownDescription || "Your meta description shows here.", 158)}</p>
            </div>
            <div className="inline-fields">
              <div className="field">
                <label htmlFor="article-canonicalUrl">Canonical URL</label>
                <input id="article-canonicalUrl" name="canonicalUrl" type="url" defaultValue={article?.canonicalUrl ?? ""} placeholder="Empty (recommended)" />
              </div>
              <div className="field">
                <label htmlFor="article-robots">Robots</label>
                <select id="article-robots" name="robots" defaultValue={article?.robots || "index, follow"}>
                  <option value="index, follow">index, follow</option>
                  <option value="index, nofollow">index, nofollow</option>
                  <option value="noindex, follow">noindex, follow</option>
                  <option value="noindex, nofollow">noindex, nofollow</option>
                </select>
              </div>
            </div>
          </section>
        </div>

        <aside className="blog-editor-side">
          <section className="card blog-editor-card blog-publish-box">
            <div className="blog-card-head">
              <h2>Publish</h2>
              <span className={`badge ${status === "published" ? "badge-success" : status === "scheduled" ? "badge-warning" : "badge-muted"}`}>
                {status === "published" ? "Live" : status === "scheduled" ? "Scheduled" : "Draft"}
              </span>
            </div>
            <div className="blog-publish-buttons">
              <button type="submit" name="intent" value="draft" className="btn btn-secondary" disabled={busy}>
                {pending ? "Saving…" : status === "published" ? "Unpublish (back to draft)" : "Save draft"}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setPreviewOpen(true)}>
                Preview
              </button>
              <button type="submit" name="intent" value="publish" className="btn btn-primary" disabled={busy}>
                {status === "published" ? "Update live article" : "Publish now"}
              </button>
              {showSchedule ? (
                <div className="field">
                  <label htmlFor="article-scheduledAt">Publish on (your time)</label>
                  <input id="article-scheduledAt" type="datetime-local" value={scheduledLocal} onChange={(event) => setScheduledLocal(event.target.value)} />
                </div>
              ) : null}
              <button
                type="submit"
                name="intent"
                value="schedule"
                className="btn btn-secondary"
                disabled={busy}
                onClick={(event) => {
                  if (!showSchedule) {
                    event.preventDefault();
                    setShowSchedule(true);
                  }
                }}
              >
                {showSchedule ? "Schedule" : "Schedule…"}
              </button>
            </div>
            {article ? (
              <div className="blog-delete">
                {confirmDelete ? (
                  <div className="blog-delete-confirm" role="alertdialog" aria-label="Delete article">
                    <p className="small">Delete this article for good? This cannot be undone.</p>
                    <div className="row gap-8">
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={deleting}
                        onClick={() =>
                          startDeleting(async () => {
                            const data = new FormData();
                            data.set("id", article.id);
                            await deleteArticleAction(data);
                            router.push("/admin/blog?deleted=1");
                            router.refresh();
                          })
                        }
                      >
                        {deleting ? "Deleting…" : "Yes, delete"}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="link-button danger-link" onClick={() => setConfirmDelete(true)}>
                    Delete article
                  </button>
                )}
              </div>
            ) : null}
          </section>

          <section className="card blog-editor-card">
            <h2>Language</h2>
            <div className="field">
              <label htmlFor="article-lang">Article language</label>
              <select id="article-lang" name="lang" value={lang} onChange={(event) => setLang(event.target.value as BlogLang)}>
                {BLOG_LANGS.map((code) => (
                  <option key={code} value={code}>
                    {LANG_NAMES[code]} ({code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
            <p className="muted small">The same article in other languages (type its slug). Used for hreflang links.</p>
            {BLOG_LANGS.filter((code) => code !== lang).map((code) => (
              <div className="field" key={code}>
                <label htmlFor={`translation-${code}`}>{LANG_NAMES[code]} version</label>
                <input id={`translation-${code}`} name={`translation_${code}`} type="text" list="blog-article-slugs" defaultValue={meta?.translations[code] ?? ""} placeholder="slug of that article" />
              </div>
            ))}
          </section>

          <section className="card blog-editor-card">
            <h2>Author and dates</h2>
            <div className="field">
              <label htmlFor="article-author">Author name</label>
              <input id="article-author" name="authorName" type="text" maxLength={120} defaultValue={meta?.authorName ?? ""} placeholder="ESIMPROVE Editorial Team" />
            </div>
            <div className="field">
              <label htmlFor="article-publishedDate">Publish date</label>
              <input id="article-publishedDate" name="publishedDate" type="date" defaultValue={article?.publishedAt ? new Date(article.publishedAt).toISOString().slice(0, 10) : ""} />
              <p className="muted small">Empty = the day you press Publish.</p>
            </div>
            <div className="field">
              <label htmlFor="article-updatedDate">Updated date</label>
              <input id="article-updatedDate" name="updatedDate" type="date" defaultValue={meta?.updatedDate ?? ""} />
              <p className="muted small">Empty = the last save.</p>
            </div>
          </section>

          <section className="card blog-editor-card">
            <h2>Category</h2>
            <div className="field">
              <label htmlFor="article-category">Category</label>
              <select id="article-category" name="categoryId" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                <option value="">No category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            <TermAdder
              kind="category"
              empty={categories.length === 0}
              onCreated={(option) => {
                setCategories((list) => (list.some((c) => c.id === option.id) ? list : [...list, option]));
                setCategoryId(option.id);
              }}
            />
          </section>

          <section className="card blog-editor-card">
            <h2>Tags</h2>
            {tags.length > 0 ? (
              <div className="chip-row blog-tag-chips">
                {tags.map((tag) => {
                  const on = selectedTags.includes(tag.id);
                  return (
                    <label key={tag.id} className={`chip ${on ? "chip-active" : ""}`}>
                      <input
                        type="checkbox"
                        name="tagIds"
                        value={tag.id}
                        checked={on}
                        className="sr-only"
                        onChange={() => setSelectedTags((list) => (on ? list.filter((id) => id !== tag.id) : [...list, tag.id]))}
                      />
                      {tag.name}
                    </label>
                  );
                })}
              </div>
            ) : null}
            <TermAdder
              kind="tag"
              empty={tags.length === 0}
              onCreated={(option) => {
                setTags((list) => (list.some((t) => t.id === option.id) ? list : [...list, option]));
                setSelectedTags((list) => (list.includes(option.id) ? list : [...list, option.id]));
              }}
            />
          </section>

          <section className="card blog-editor-card">
            <h2>Featured image</h2>
            {featuredImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="blog-featured-preview" src={featuredImage} alt={featuredAlt || "Featured image preview"} />
            ) : (
              <>
                <ArticleArt {...coverArt({ slug: slug.replace(/-improved(-\d+)?$/, ""), title })} className="blog-featured-preview" />
                <p className="muted small">Automatic cover. It is used until you upload a picture.</p>
              </>
            )}
            <div className="field">
              <label htmlFor="article-featuredUpload" className="btn btn-secondary file-button">
                {uploading ? "Uploading…" : featuredImage ? "Replace image" : "Upload image"}
              </label>
              <input
                id="article-featuredUpload"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                className="sr-only"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void uploadFeatured(file);
                }}
              />
              <p className="muted small">JPG, PNG, WebP, GIF or AVIF, up to 5 MB. Saved permanently.</p>
              {uploadError ? <p className="field-error small">{uploadError}</p> : null}
            </div>
            <div className="field">
              <label htmlFor="article-featuredImage">Or image address</label>
              <input id="article-featuredImage" name="featuredImage" type="text" value={featuredImage} onChange={(event) => setFeaturedImage(event.target.value)} placeholder="https://… or /media/blog/…" />
            </div>
            <div className="field">
              <label htmlFor="article-featuredAlt">Alt text {featuredImage ? "(required)" : ""}</label>
              <input id="article-featuredAlt" name="featuredAlt" type="text" maxLength={300} value={featuredAlt} onChange={(event) => setFeaturedAlt(event.target.value)} placeholder="Describe the picture" />
            </div>
            <div className="field">
              <label htmlFor="article-ogImage">Social share image (Open Graph)</label>
              <input id="article-ogImage" name="ogImage" type="text" value={ogImage} onChange={(event) => setOgImage(event.target.value)} placeholder="Empty = the featured image or automatic cover" />
            </div>
          </section>

          <section className="card blog-editor-card">
            <h2>Links</h2>
            <div className="field">
              <label htmlFor="article-country">Related country page</label>
              <select id="article-country" name="countrySlug" defaultValue={meta?.countrySlug ?? ""}>
                <option value="">None</option>
                {destinations.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.name}
                  </option>
                ))}
              </select>
              <p className="muted small">The article links to this country&apos;s eSIM page.</p>
            </div>
            <fieldset className="field related-list">
              <legend>Related articles</legend>
              {articles.length === 0 ? <p className="muted small">No other published articles yet.</p> : null}
              {articles.map((a) => {
                const on = relatedSlugs.includes(a.slug);
                return (
                  <label key={a.slug} className="related-option">
                    <input
                      type="checkbox"
                      name="relatedSlugs"
                      value={a.slug}
                      checked={on}
                      disabled={!on && relatedSlugs.length >= 6}
                      onChange={() => setRelatedSlugs((list) => (on ? list.filter((s) => s !== a.slug) : [...list, a.slug]))}
                    />
                    <span>{a.name}</span>
                  </label>
                );
              })}
              <p className="muted small">Pick up to 6. None picked = articles from the same category.</p>
            </fieldset>
          </section>
        </aside>
      </div>

      <datalist id="blog-article-slugs">
        {articles.map((a) => (
          <option key={a.slug} value={a.slug}>
            {a.name}
          </option>
        ))}
      </datalist>

      {previewOpen ? (
        <div className="blog-preview-overlay" role="dialog" aria-modal="true" aria-label="Article preview">
          <div className="blog-preview-panel">
            <div className="blog-preview-bar">
              <strong>Preview (not saved yet)</strong>
              <button type="button" className="btn btn-secondary" autoFocus onClick={() => setPreviewOpen(false)}>
                Close
              </button>
            </div>
            <article className="blog-article blog-preview-article" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
              <h1>{title || "Untitled article"}</h1>
              {excerpt ? <p className="es-page-lead">{excerpt}</p> : null}
              {featuredImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="blog-article-image" src={featuredImage} alt={featuredAlt} />
              ) : (
                <ArticleArt {...coverArt({ slug: slug.replace(/-improved(-\d+)?$/, ""), title })} className="blog-article-image" />
              )}
              <div className="blog-article-body" dangerouslySetInnerHTML={{ __html: previewHtml(body) }} />
              {faq.some((f) => f.question && f.answer) ? (
                <section className="blog-faq">
                  <h2>FAQ</h2>
                  {faq
                    .filter((f) => f.question && f.answer)
                    .map((f, i) => (
                      <details key={i} className="blog-faq-item" open>
                        <summary>{f.question}</summary>
                        <p>{f.answer}</p>
                      </details>
                    ))}
                </section>
              ) : null}
            </article>
          </div>
        </div>
      ) : null}
    </form>
  );
}
