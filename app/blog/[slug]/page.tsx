import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { eq } from "drizzle-orm";
import { getPublishedArticleBySlug, getRelatedArticles, listAllPublishedArticles } from "@/lib/blog";
import { destinations } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import {
  BLOG_LANGS,
  blogArticlePath,
  buildFaqPageJsonLd,
  demoteBodyH1,
  loadBlogMeta,
  type BlogArticleMeta,
} from "@/lib/blog-meta";
import { loadSeoSettings, buildArticleJsonLd, buildBreadcrumbJsonLd } from "@/lib/seo";
import { noIndex, siteUrl } from "@/lib/config";
import { getI18n } from "@/lib/i18n/server";
import { localeIntl, locales, localeDescriptors } from "@/lib/i18n/config";
import { EDITORIAL_ARTICLES, EDITORIAL_AUTHOR, editorialCategoryName, getEditorialArticle } from "@/lib/editorial";
import { editorialArticleMetadata, EditorialArticlePage } from "@/components/blog/editorial-article-page";
import { hasPriceText, markAppPrices } from "@/lib/blog-app-prices";
import { ArticleDiagram } from "@/components/blog/article-diagram";
import { ArticleArt } from "@/components/blog/article-art";
import { coverArt } from "@/lib/editorial/cover-art";
import { editorialImageUrl } from "@/lib/blog-public";
import { CountryPriceTable } from "@/components/blog/country-price-table";
import { TRAVEL_GUIDES, getTravelGuide } from "@/lib/travel-guides";
import { publishedOverrides } from "@/lib/blog-overrides";
import { travelGuideMetadata, TravelGuidePage } from "@/components/blog/travel-guide-page";

export const dynamic = "force-dynamic";

function absoluteUrl(path: string): string {
  return `${siteUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

/** The built-in article at this address, unless an admin article replaces it. */
async function builtInArticle(slug: string) {
  const editorial = getEditorialArticle(slug);
  const guide = editorial ? undefined : getTravelGuide(slug);
  if (!editorial && !guide) return {};
  let replaced = false;
  try {
    replaced = (await publishedOverrides(await getDb())).has(slug);
  } catch {
    // Built-in articles do not need the database.
  }
  return replaced ? {} : { editorial, guide };
}

/**
 * hreflang for an admin article. An article is written in one language
 * (meta.lang, English by default) and can name its translations. Without
 * translations an English article keeps the old behaviour: every language
 * points at the one English URL.
 */
async function articleLanguages(db: Database, slug: string, meta: BlogArticleMeta): Promise<Record<string, string>> {
  const own = absoluteUrl(blogArticlePath(slug, meta.lang));
  const entries = Object.entries(meta.translations) as [(typeof BLOG_LANGS)[number], string][];
  if (entries.length === 0) {
    if (meta.lang !== "en") return { [localeDescriptors[meta.lang].htmlLang]: own, "x-default": own };
    const all: Record<string, string> = Object.fromEntries(locales.map((code) => [localeDescriptors[code].htmlLang, own]));
    all["x-default"] = own;
    return all;
  }
  const languages: Record<string, string> = { [localeDescriptors[meta.lang].htmlLang]: own };
  for (const [code, otherSlug] of entries) {
    // Only advertise translations that are really live.
    if (await getPublishedArticleBySlug(db, otherSlug)) {
      languages[localeDescriptors[code].htmlLang] = absoluteUrl(blogArticlePath(otherSlug, code));
    }
  }
  languages["x-default"] = languages[localeDescriptors.en.htmlLang] ?? own;
  return languages;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { editorial, guide } = await builtInArticle(slug);
  if (editorial) return editorialArticleMetadata(editorial);
  if (guide) return travelGuideMetadata(guide);
  const db = await getDb();
  const article = await getPublishedArticleBySlug(db, slug);
  if (!article) notFound();

  const { locale } = await getI18n();
  const meta = await loadBlogMeta(db, article.id);
  const title = article.seoTitle || article.title;
  const description = article.seoDescription || article.excerpt;
  const canonical = article.canonicalUrl || blogArticlePath(article.slug, meta.lang);
  // Open Graph image: the featured image when none is set.
  const image = article.ogImage || article.featuredImage || editorialImageUrl(siteUrl, article.slug);

  // An article lives at the URL of its own language (/blog/x for English,
  // /es/blog/x for Spanish). The same article under another language prefix
  // keeps translated navigation but must not compete with it.
  const robots: Metadata["robots"] =
    locale !== meta.lang
      ? { index: false, follow: true }
      : parseRobots(article.robots);

  const blogLanguages = await articleLanguages(db, article.slug, meta);

  return {
    title,
    description,
    alternates: { canonical, languages: blogLanguages },
    robots,
    openGraph: {
      title,
      description,
      url: canonical,
      type: "article",
      publishedTime: article.publishedAt?.toISOString(),
      modifiedTime: (meta.updatedDate ? new Date(meta.updatedDate) : article.updatedAt).toISOString(),
      ...(image ? { images: [{ url: image, alt: article.featuredAlt || title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

function parseRobots(value: string) {
  // Demo, preview and staging deployments are never indexable.
  if (noIndex) return { index: false, follow: false, nocache: true };
  const normalized = value.toLowerCase();
  return {
    index: !normalized.includes("noindex"),
    follow: !normalized.includes("nofollow"),
  };
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { t, href, locale } = await getI18n();
  const { slug } = await params;
  const { editorial, guide } = await builtInArticle(slug);
  if (editorial) return <EditorialArticlePage article={editorial} />;
  if (guide) return <TravelGuidePage guide={guide} />;
  const db = await getDb();
  const [found, settings] = await Promise.all([
    getPublishedArticleBySlug(db, slug),
    loadSeoSettings(db),
  ]);
  if (!found) notFound();
  // A replacement for a built-in article keeps that article's category.
  const builtInCategory = (getEditorialArticle(slug) ?? getTravelGuide(slug))?.category;
  const article = builtInCategory
    ? { ...found, categorySlug: builtInCategory, categoryName: editorialCategoryName(builtInCategory) }
    : found;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const formatDate = (date: Date | null): string => {
    if (!date) return "";
    return new Intl.DateTimeFormat(localeIntl(locale), {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(date);
  };

  const meta = await loadBlogMeta(db, article.id);
  // Without an author chosen in the admin, the team signs the article (never the admin account's name).
  const authorName = meta.authorName || EDITORIAL_AUTHOR;
  const updatedAt = meta.updatedDate ? new Date(`${meta.updatedDate}T12:00:00Z`) : article.updatedAt;
  const related = meta.relatedSlugs.length > 0 ? await pickedRelated(db, meta.relatedSlugs, article.id) : await getRelatedArticles(db, article.id, article.categoryId, 3);
  const [country] = meta.countrySlug
    ? await db.select({ slug: destinations.slug, name: destinations.name }).from(destinations).where(eq(destinations.slug, meta.countrySlug)).limit(1)
    : [];
  const priceCountry = country?.slug ?? (await countryInSlug(db, article.slug));
  const faqJsonLd = buildFaqPageJsonLd(meta.faq);
  const bodyDir = meta.lang === "ar" ? "rtl" : "ltr";
  const canonical = article.canonicalUrl || absoluteUrl(blogArticlePath(article.slug, meta.lang));
  const articleJsonLd = buildArticleJsonLd(settings, {
    title: article.seoTitle || article.title,
    description: article.seoDescription || article.excerpt,
    url: canonical,
    image: article.ogImage || article.featuredImage || editorialImageUrl(siteUrl, article.slug),
    publishedAt: article.publishedAt,
    updatedAt,
    authorName,
    authorTeamUrl: authorName === EDITORIAL_AUTHOR ? absoluteUrl("/about") : undefined,
    inLanguage: meta.lang,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: t("nav.home"), url: siteUrl },
    { name: t("blog.metaTitle"), url: absoluteUrl("/blog") },
    ...(article.categoryName && article.categorySlug
      ? [{ name: article.categoryName, url: absoluteUrl(`/blog/category/${article.categorySlug}`) }]
      : []),
    { name: article.title, url: canonical },
  ]);

  return (
    <div className="es-page">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: articleJsonLd }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }}
      />
      {faqJsonLd ? (
        <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: faqJsonLd }} />
      ) : null}

      <nav aria-label="Breadcrumb" className="breadcrumbs">
        <Link href={href("/")}>{t("nav.home")}</Link>
        <span aria-hidden="true">/</span>
        <Link href={href("/blog")}>{t("blog.metaTitle")}</Link>
        {article.categoryName && article.categorySlug ? (
          <>
            <span aria-hidden="true">/</span>
            <Link href={href(`/blog/category/${article.categorySlug}`)}>{article.categoryName}</Link>
          </>
        ) : null}
        <span aria-hidden="true">/</span>
        <span aria-current="page">{article.title}</span>
      </nav>

      {locale !== meta.lang && meta.lang === "en" ? (
        <div className="callout section-tight">
          <p>{t("blog.contentNotice")}</p>
        </div>
      ) : null}

      <article className="blog-article">
        <header className="blog-article-header">
          {article.categoryName ? <p className="es-eyebrow">{article.categoryName}</p> : null}
          <h1>{article.title}</h1>
          {article.excerpt ? <p className="es-page-lead" data-app-price={hasPriceText(article.excerpt) ? "" : undefined}>{article.excerpt}</p> : null}
          <p className="small muted">
            {t("blog.by", { author: authorName })} ·{" "}
            {article.publishedAt ? (
              <time dateTime={article.publishedAt.toISOString()}>
                {formatDate(article.publishedAt)}
              </time>
            ) : null}
            {updatedAt.getTime() - (article.publishedAt?.getTime() ?? 0) > 86_400_000 ? (
              <>
                {" "}
                · {t("blog.updated")}{" "}
                <time dateTime={updatedAt.toISOString()}>
                  {formatDate(updatedAt)}
                </time>
              </>
            ) : null}
          </p>
        </header>

        {article.featuredImage ? (
          <img
            src={article.featuredImage}
            alt={article.featuredAlt || article.title}
            className="blog-article-image"
            loading="eager"
          />
        ) : (
          <figure className="blog-editorial-hero">
            <ArticleArt {...((getEditorialArticle(article.slug) ?? getTravelGuide(article.slug))?.art ?? coverArt(article))} className="blog-editorial-art" />
          </figure>
        )}

        <div
          className="blog-article-body"
          lang={meta.lang}
          dir={bodyDir}
          dangerouslySetInnerHTML={{ __html: markAppPrices(demoteBodyH1(article.bodyHtml)) }}
        />

        {priceCountry ? (
          <div className="blog-article-body">
            <CountryPriceTable db={db} slug={priceCountry} t={t} href={href} locale={locale} />
            {meta.lang === "en" ? <ArticleDiagram slug={article.slug} /> : null}
          </div>
        ) : null}

        {country ? (
          <aside className="card blog-country-cta" aria-labelledby="country-cta-heading">
            <h2 id="country-cta-heading">{t("blog.countryCtaTitle", { country: country.name })}</h2>
            <p>{t("blog.countryCtaBody")}</p>
            <Link className="btn btn-primary" href={href(`/destinations/${country.slug}`)}>
              {t("blog.countryCtaButton", { country: country.name })}
            </Link>
          </aside>
        ) : null}

        {meta.faq.length > 0 ? (
          <section className="blog-faq" aria-labelledby="faq-heading" lang={meta.lang} dir={bodyDir}>
            <h2 id="faq-heading">{t("blog.faqTitle")}</h2>
            {meta.faq.map((item, index) => (
              <details key={index} className="blog-faq-item" data-app-price={hasPriceText(`${item.question} ${item.answer}`) ? "" : undefined}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </section>
        ) : null}

        {article.tags.length > 0 ? (
          <footer className="blog-article-tags">
            <p className="es-eyebrow">{t("blog.tags")}</p>
            <div className="chip-row">
              {article.tags.map((tag) => (
                <Link key={tag.id} className="chip" href={href(`/blog/tag/${tag.slug}`)}>
                  {tag.name}
                </Link>
              ))}
            </div>
          </footer>
        ) : null}

        <section className="card section-tight" aria-labelledby="share-heading">
          <h2 id="share-heading">{t("blog.shareTitle")}</h2>
          <div className="row gap-8">
            <a
              className="chip"
              href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(canonical)}&text=${encodeURIComponent(article.title)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("blog.shareX")}
            </a>
            <a
              className="chip"
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonical)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("blog.shareLinkedIn")}
            </a>
            <a
              className="chip"
              href={`mailto:?subject=${encodeURIComponent(article.title)}&body=${encodeURIComponent(canonical)}`}
            >
              {t("blog.shareEmail")}
            </a>
          </div>
        </section>
      </article>

      {related.length > 0 ? (
        <section className="es-page-section" aria-labelledby="related-heading">
          <div className="es-page-section-head">
            <p className="es-eyebrow">{t("blog.keepReading")}</p>
            <h2 id="related-heading">{t("blog.related")}</h2>
          </div>
          <div className="es-page-grid es-page-grid-3">
            {related.map((item) => (
              <article key={item.id} className="es-static-card blog-card">
                {item.featuredImage ? (
                  <img
                    src={item.featuredImage}
                    alt={item.featuredAlt || item.title}
                    className="blog-card-image"
                    loading="lazy"
                  />
                ) : (
                  <ArticleArt {...((getEditorialArticle(item.slug) ?? getTravelGuide(item.slug))?.art ?? coverArt(item))} className="blog-card-image" decorative />
                )}
                <div className="blog-card-body">
                  <h3>
                    <Link className="link" href={href(`/blog/${item.slug}`)}>
                      {item.title}
                    </Link>
                  </h3>
                  <p>{item.excerpt}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** "south-korea" for "south-korea-esim-data-plans-guide": the country an article is named after. */
async function countryInSlug(db: Database, slug: string): Promise<string | null> {
  const rows = await db.select({ slug: destinations.slug }).from(destinations);
  const matches = rows.map((row) => row.slug).filter((name) => slug.startsWith(`${name}-esim`));
  return matches.sort((a, b) => b.length - a.length)[0] ?? null;
}

type RelatedCard = { id: string; slug: string; title: string; excerpt: string; featuredImage: string; featuredAlt: string };

/** The related articles the editor picked, in that order: admin articles or built-in guides. */
async function pickedRelated(db: Database, slugs: string[], selfId: string): Promise<RelatedCard[]> {
  const published = (await listAllPublishedArticles(db)).filter((a) => a.id !== selfId);
  const builtIn = [...EDITORIAL_ARTICLES, ...TRAVEL_GUIDES];
  const cards: RelatedCard[] = [];
  for (const slug of slugs) {
    const own = published.find((a) => a.slug === slug);
    if (own) {
      cards.push(own);
      continue;
    }
    const guide = builtIn.find((a) => a.slug === slug);
    if (guide) {
      cards.push({ id: guide.slug, slug: guide.slug, title: guide.title, excerpt: "description" in guide ? String(guide.description ?? "") : "", featuredImage: "", featuredAlt: "" });
    }
  }
  return cards;
}
