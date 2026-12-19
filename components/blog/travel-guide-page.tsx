import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { getI18n } from "@/lib/i18n/server";
import { localeIntl } from "@/lib/i18n/config";
import { siteName } from "@/lib/config";
import { blogMetadata, blogUrl } from "@/lib/blog-seo";
import { editorialImageUrl } from "@/lib/blog-public";
import { EDITORIAL_AUTHOR, editorialCategoryName, plainInline } from "@/lib/editorial";
import {
  getTravelGuide,
  hasPrice,
  travelGuideCard,
  travelGuideMinutes,
  travelGuideWordCount,
  type TravelGuide,
  type TravelGuideBlock,
} from "@/lib/travel-guides";
import { TRAVEL_GUIDE_REFERENCES } from "@/lib/travel-guides/references";
import { ArticleArt } from "@/components/blog/article-art";
import { ArticleDiagram } from "@/components/blog/article-diagram";
import { BlogCardView } from "@/components/blog/blog-card";
import { renderArticleInline } from "@/components/blog/editorial-article";

type Href = (path: string) => string;

export async function travelGuideMetadata(guide: TravelGuide): Promise<Metadata> {
  const image = editorialImageUrl(blogUrl("/"), guide.slug);
  return blogMetadata({
    path: `/blog/${guide.slug}`,
    title: guide.seoTitle,
    absoluteTitle: true,
    description: guide.description,
    openGraph: {
      type: "article",
      publishedTime: `${guide.publishedAt}T00:00:00Z`,
      modifiedTime: `${guide.updatedAt}T00:00:00Z`,
      authors: [EDITORIAL_AUTHOR],
      section: editorialCategoryName(guide.category),
      tags: guide.keywords,
      images: [{ url: image, width: 1200, height: 630, alt: guide.art.alt }],
    },
    twitter: { images: [image] },
  });
}

export function travelGuideJsonLd(guide: TravelGuide): string {
  const url = blogUrl(`/blog/${guide.slug}`);
  const references = TRAVEL_GUIDE_REFERENCES[guide.slug] ?? [];
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: guide.title,
        description: guide.description,
        url,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        image: {
          "@type": "ImageObject",
          url: editorialImageUrl(blogUrl("/"), guide.slug),
          width: 1200,
          height: 630,
          caption: guide.art.alt,
        },
        datePublished: `${guide.publishedAt}T00:00:00Z`,
        dateModified: `${guide.updatedAt}T00:00:00Z`,
        inLanguage: "en",
        keywords: guide.keywords.join(", "),
        wordCount: travelGuideWordCount(guide),
        author: { "@type": "Organization", name: EDITORIAL_AUTHOR, url: blogUrl("/about") },
        publisher: { "@type": "Organization", "@id": `${blogUrl("/")}#organization`, name: siteName, url: blogUrl("/") },
        citation: references.map((reference) => reference.url),
        speakable: { "@type": "SpeakableSpecification", cssSelector: [".blog-answer", ".blog-direct-answer"] },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: blogUrl("/") },
          { "@type": "ListItem", position: 2, name: "Blog", item: blogUrl("/blog") },
          { "@type": "ListItem", position: 3, name: guide.title, item: url },
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        mainEntity: guide.faq.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: plainInline(item.a) },
        })),
      },
      ...(guide.howTo
        ? [
            {
              "@type": "HowTo",
              name: guide.howTo.name,
              totalTime: guide.howTo.totalTime,
              step: guide.howTo.steps.map((text, index) => ({ "@type": "HowToStep", position: index + 1, text })),
            },
          ]
        : []),
    ],
  }).replace(/</g, "\\u003c");
}

/** The Android app shows Google Play prices only, so website prices are hidden there (app/android-app.css). */
const inAppHide = (hidden: boolean) => (hidden ? "" : undefined);
const isCostQuestion = (text: string) => /\bcost\b/i.test(text);

/** Text whose sentences with a price are hidden in the app. */
function Priced({ text, href }: { text: string; href: Href }) {
  if (!hasPrice(text)) return <>{renderArticleInline(text, href)}</>;
  return (
    <>
      {text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map((sentence, index) => (
        <span key={index} data-app-price={inAppHide(hasPrice(sentence))}>
          {index > 0 ? " " : null}
          {renderArticleInline(sentence, href)}
        </span>
      ))}
    </>
  );
}

function ShopButton({ guide, href }: { guide: TravelGuide; href: Href }) {
  return (
    <Link
      className="es-button es-button-primary"
      href={href(guide.cta.href)}
      data-track={guide.destination ? "blog_destination_clicked" : "cta_clicked"}
    >
      {guide.cta.label}
    </Link>
  );
}

function Block({ block, next, guide, href }: { block: TravelGuideBlock; next?: TravelGuideBlock; guide: TravelGuide; href: Href }) {
  if (typeof block === "string") {
    // The sentence that introduces a price table or price list goes with it.
    const introducesPrices =
      typeof next === "object" &&
      (("table" in next && hasPrice(next.table.rows.flat().join(" "))) || ("ul" in next && next.ul.every(hasPrice)));
    return (
      <p data-app-price={inAppHide(introducesPrices)}>
        <Priced text={block} href={href} />
      </p>
    );
  }
  if ("direct" in block) {
    return (
      <p className="blog-direct-answer">
        <Priced text={block.direct} href={href} />
      </p>
    );
  }
  if ("h2" in block) {
    return (
      <h2 id={block.id} data-app-price={inAppHide(isCostQuestion(block.h2))}>
        {block.h2}
      </h2>
    );
  }
  if ("ul" in block || "ol" in block) {
    const items = ("ul" in block ? block.ul : block.ol).map((item, index) => (
      <li key={index} data-app-price={inAppHide(hasPrice(item))}>
        {renderArticleInline(item, href)}
      </li>
    ));
    return "ul" in block ? <ul>{items}</ul> : <ol>{items}</ol>;
  }
  if ("table" in block) {
    const { head, rows } = block.table;
    const priced = hasPrice(rows.flat().join(" "));
    return (
      <div
        className="blog-table-scroll"
        tabIndex={0}
        role="region"
        aria-label={priced ? "Plans and prices" : "Comparison"}
        data-app-price={inAppHide(priced)}
      >
        <table className="blog-table">
          <thead>
            <tr>
              {head.map((cell, index) => (
                <th key={index} scope="col">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, index) =>
                  index === 0 ? (
                    <th key={index} scope="row">
                      {renderArticleInline(cell, href)}
                    </th>
                  ) : (
                    <td key={index}>{renderArticleInline(cell, href)}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <p className="blog-guide-shop">
      <ShopButton guide={guide} href={href} />
    </p>
  );
}

export async function TravelGuidePage({ guide }: { guide: TravelGuide }) {
  const { t, href, locale } = await getI18n();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const dateFormat = new Intl.DateTimeFormat(localeIntl(locale), { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  const published = new Date(`${guide.publishedAt}T00:00:00Z`);
  const labels = {
    minRead: (minutes: number) => t("blog.minRead", { minutes }),
    formatDate: (date: Date) => dateFormat.format(date),
  };
  const related = guide.related.flatMap((slug) => getTravelGuide(slug) ?? []).map(travelGuideCard);
  const headings = guide.body.filter((block): block is { h2: string; id: string } => typeof block !== "string" && "h2" in block);

  // The guide is English only (lang="en"), so its fixed labels are English too.
  return (
    <div className="es-page blog-article-page">
      <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: travelGuideJsonLd(guide) }} />

      <nav aria-label="Breadcrumb" className="breadcrumbs">
        <Link href={href("/")}>{t("nav.home")}</Link>
        <span aria-hidden="true">/</span>
        <Link href={href("/blog")}>{t("blog.metaTitle")}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{guide.title}</span>
      </nav>

      {locale !== "en" ? (
        <div className="callout section-tight">
          <p>{t("blog.translationPending")}</p>
        </div>
      ) : null}

      <article className="blog-editorial" lang="en" dir="ltr">
        <header className="blog-editorial-header">
          <p className="es-eyebrow">
            <Link href={href(`/blog/category/${guide.category}`)}>{editorialCategoryName(guide.category)}</Link>
          </p>
          <h1>{guide.title}</h1>
          <p className="blog-byline">
            <span>{t("blog.by", { author: EDITORIAL_AUTHOR })}</span>
            <span aria-hidden="true"> · </span>
            <time dateTime={published.toISOString()}>{t("blog.publishedOn", { date: dateFormat.format(published) })}</time>
            <span aria-hidden="true"> · </span>
            <span>{labels.minRead(travelGuideMinutes(guide))}</span>
          </p>
        </header>

        <figure className="blog-editorial-hero">
          <ArticleArt theme={guide.art.theme} alt={guide.art.alt} className="blog-editorial-art" />
        </figure>

        <div className="blog-editorial-layout">
          <nav className="blog-toc" aria-labelledby="toc-heading">
            <p id="toc-heading" className="blog-toc-title">
              In this guide
            </p>
            <ol>
              <li>
                <a href="#key-facts">Key facts at a glance</a>
              </li>
              {headings.map((item) => (
                <li key={item.id} data-app-price={inAppHide(isCostQuestion(item.h2))}>
                  <a href={`#${item.id}`}>{item.h2}</a>
                </li>
              ))}
              <li>
                <a href="#faq">Frequently asked questions</a>
              </li>
            </ol>
          </nav>

          <div className="blog-editorial-body">
            <section className="blog-answer" aria-labelledby="quick-answer">
              <h2 id="quick-answer" className="blog-answer-title">
                Quick answer
              </h2>
              <p>
                <Priced text={guide.quickAnswer} href={href} />
              </p>
              <div className="blog-answer-shop">
                <ShopButton guide={guide} href={href} />
              </div>
            </section>

            <h2 id="key-facts">Key facts at a glance</h2>
            <div className="blog-table-scroll" tabIndex={0} role="region" aria-labelledby="key-facts">
              <table className="blog-table">
                <tbody>
                  {guide.keyFacts.map(([label, value = ""]) => (
                    <tr key={label} data-app-price={inAppHide(hasPrice(value))}>
                      <th scope="row">{label}</th>
                      <td>{renderArticleInline(value, href)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ArticleDiagram slug={guide.slug} />

            {guide.body.map((block, index) => (
              <Block key={index} block={block} next={guide.body[index + 1]} guide={guide} href={href} />
            ))}

            <section aria-labelledby="faq">
              <h2 id="faq">Frequently asked questions</h2>
              {guide.faq.map((item) => (
                <div key={item.q} data-app-price={inAppHide(isCostQuestion(item.q))}>
                  <h3>{item.q}</h3>
                  <p>
                    <Priced text={item.a} href={href} />
                  </p>
                </div>
              ))}
            </section>

            <section className="blog-references" aria-labelledby="references">
              <h2 id="references">Sources and further reading</h2>
              <ul>
                {(TRAVEL_GUIDE_REFERENCES[guide.slug] ?? []).map((reference) => (
                  <li key={reference.url}>
                    <a href={reference.url} target="_blank" rel="noopener noreferrer">
                      {reference.label}
                    </a>{" "}
                    <span className="muted">— {reference.publisher}</span>
                  </li>
                ))}
              </ul>
            </section>

            <aside className="blog-cta">
              <p className="blog-cta-title">
                <Priced text={guide.cta.closing} href={href} />
              </p>
              <ShopButton guide={guide} href={href} />
            </aside>

            <p className="blog-editorial-note" data-app-price="">
              {guide.note}
            </p>
          </div>
        </div>
      </article>

      <section className="es-page-section" aria-labelledby="related-heading">
        <div className="es-page-section-head">
          <p className="es-eyebrow">{t("blog.keepReading")}</p>
          <h2 id="related-heading">{t("blog.related")}</h2>
        </div>
        <div className="blog-grid">
          {related.map((card) => (
            <BlogCardView key={card.key} card={card} href={href} labels={labels} track="related_article_clicked" />
          ))}
        </div>
      </section>
    </div>
  );
}
