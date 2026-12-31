import { ImageResponse } from "next/og";
import { ArticleArt } from "@/components/blog/article-art";
import { getDb } from "@/lib/db/client";
import { getPublishedArticleBySlug } from "@/lib/blog";
import { loadBlogMeta } from "@/lib/blog-meta";
import { editorialCategoryName, getEditorialArticle } from "@/lib/editorial";
import { coverArt } from "@/lib/editorial/cover-art";
import { getTravelGuide } from "@/lib/travel-guides";

/**
 * 1200×630 PNG for Open Graph / social cards and Article structured data.
 * Social networks do not accept SVG previews, so the editorial illustration
 * is rasterised here together with the title.
 */
/** A published admin article (also one that replaces a built-in article), or null. */
async function adminArticle(slug: string) {
  try {
    const db = await getDb();
    const article = await getPublishedArticleBySlug(db, slug);
    if (!article) return null;
    // The picture's font has no Arabic letters, so Arabic articles get the drawing only.
    const { lang } = await loadBlogMeta(db, article.id);
    return { title: lang === "ar" ? "" : article.title, category: article.categoryName ?? "Blog", art: coverArt(article) };
  } catch {
    return null;
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const builtIn = getEditorialArticle(slug) ?? getTravelGuide(slug);
  const own = await adminArticle(slug);
  const article = builtIn
    ? { title: own ? own.title : builtIn.title, category: editorialCategoryName(builtIn.category), art: builtIn.art }
    : own;
  if (!article) return new Response("Not found", { status: 404 });

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#11182c" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex" }}>
          <ArticleArt theme={article.art.theme} alt="" width={1200} height={675} decorative />
        </div>
        <div
          style={{
            position: "absolute",
            left: 0,
            bottom: 0,
            width: 1200,
            display: "flex",
            flexDirection: "column",
            padding: "40px 56px",
            background: "rgba(17, 24, 44, 0.88)",
            color: "#ffffff",
          }}
        >
          <div style={{ display: "flex", fontSize: 26, color: "#5acf70", letterSpacing: 1 }}>
            {`ESIMPROVE · ${article.category.toUpperCase()}`}
          </div>
          <div style={{ display: "flex", fontSize: 54, fontWeight: 700, lineHeight: 1.12, marginTop: 10 }}>{article.title}</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" },
    },
  );
}
