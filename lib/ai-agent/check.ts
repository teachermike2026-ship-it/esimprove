/**
 * "Check all articles": plain code, no Claude call, so it costs nothing and
 * always gives the same answer. Reads the database and the built-in articles,
 * and opens only pages of this site that it does not know.
 */
import type { Database } from "@/lib/db/client";
import { siteUrl } from "@/lib/config";
import { getAllPublishedPlansUncached, getRegions } from "@/lib/catalog";
import { listBlogArticlesAdmin, listCategoriesWithCounts } from "@/lib/blog";
import { splitLocalePath } from "@/lib/i18n/config";
import { listAllBlogCategories } from "@/lib/travel-guides/listing";
import { loadSiteContent, type SourceArticle } from "./content";
import { internalPath, linksIn } from "./drafts";
import type { AiJobResult, CheckFinding } from "./jobs";

const MAX_PAGES_TO_OPEN = 40;

type OpenPage = (path: string) => Promise<number | null>;

/** HTTP status of a page of this site, or null when it could not be reached. */
const openPage: OpenPage = async (path) => {
  try {
    const response = await fetch(new URL(path, siteUrl), { redirect: "follow", signal: AbortSignal.timeout(8_000), headers: { "user-agent": "ESIMPROVE-link-check" } });
    await response.body?.cancel();
    return response.status;
  } catch {
    return null;
  }
};

export async function checkContent(db: Database, open: OpenPage = openPage): Promise<AiJobResult> {
  const [content, { articles: all }, regions, blogCategoryLinks, categories, plans] = await Promise.all([
    loadSiteContent(db),
    listBlogArticlesAdmin(db),
    getRegions(db),
    listAllBlogCategories(db),
    listCategoriesWithCounts(db),
    getAllPublishedPlansUncached(db),
  ]);
  const known = new Set([
    ...content.paths,
    ...plans.map((item) => `/plans/${item.slug}`),
    ...regions.map((item) => `/regions/${item.slug}`),
    ...blogCategoryLinks.map((item) => `/blog/category/${item.slug}`),
  ]);
  const waiting = new Set(all.filter((item) => item.status !== "published").map((item) => `/blog/${item.slug}`));
  const findings: CheckFinding[] = [];
  const notes: string[] = [];

  const hrefOf = (article: SourceArticle) => (article.ref.startsWith("cms:") ? `/admin/blog/${article.ref.slice(4)}/edit` : `/blog/${article.slug}`);
  const add = (article: SourceArticle, problem: string) =>
    findings.push({ area: "article", name: article.title || `/${article.slug}`, href: hrefOf(article), problem, builtIn: article.ref.startsWith("builtin:") });

  const unknown = new Map<string, SourceArticle[]>();
  let links = 0;
  const seen = { title: new Map<string, SourceArticle>(), description: new Map<string, SourceArticle>() };

  for (const article of content.live) {
    if (!article.title.trim()) add(article, "Title is missing.");
    if (!article.seoTitle.trim()) add(article, "SEO title is missing.");
    else if (article.seoTitle.length > 70) add(article, `SEO title is too long (${article.seoTitle.length} characters). Google cuts it at about 60.`);
    if (!article.description.trim()) add(article, "Meta description is missing.");
    else if (article.description.length > 170) add(article, `Meta description is too long (${article.description.length} characters). Aim for about 155.`);
    for (const [kind, value] of [["title", article.seoTitle || article.title], ["description", article.description]] as const) {
      const key = value.trim().toLowerCase();
      if (!key) continue;
      const other = seen[kind].get(key);
      if (other) add(article, `Same ${kind === "title" ? "SEO title" : "meta description"} as “${other.title}”.`);
      else seen[kind].set(key, article);
    }
    if (article.faq.length === 0) add(article, "No FAQ questions.");
    if (/<img\b(?![^>]*\balt\s*=\s*"[^"]+")[^>]*>/i.test(article.html)) add(article, "A picture has no description (alt text).");

    const paths = [...new Set(linksIn(article.html).map(internalPath).filter((path): path is string => path !== null))];
    links += paths.length;
    if (!article.countrySlug && !paths.some((path) => splitLocalePath(path).pathname.startsWith("/destinations/"))) {
      add(article, "No link to a country page.");
    }
    if (article.countrySlug && !content.destinations.some((item) => item.slug === article.countrySlug)) {
      add(article, `The chosen country page /destinations/${article.countrySlug} does not exist.`);
    }
    for (const path of paths) {
      const plain = splitLocalePath(path).pathname;
      if (known.has(path) || known.has(plain)) continue;
      if (waiting.has(plain)) add(article, `Broken link: ${path} (that article is not published).`);
      else unknown.set(path, [...(unknown.get(path) ?? []), article]);
    }
  }

  const toOpen = [...unknown.keys()].slice(0, MAX_PAGES_TO_OPEN);
  const statuses = await Promise.all(toOpen.map(open));
  let unreachable = 0;
  toOpen.forEach((path, index) => {
    const status = statuses[index];
    if (status === null || status === undefined || status >= 500 || status === 429) unreachable += 1;
    else if (status >= 400) for (const article of unknown.get(path)!) add(article, `Broken link: ${path} (page not found).`);
  });
  const notChecked = unreachable + Math.max(0, unknown.size - toOpen.length);
  if (notChecked) notes.push(`${notChecked} link(s) could not be checked. Run the check again later.`);
  notes.push("Links to other websites are not opened.");

  for (const category of categories) {
    const addCategory = (problem: string) =>
      findings.push({ area: "category", name: category.name || `/${category.slug}`, href: "/admin/blog/categories", problem, builtIn: false });
    if (!category.name.trim()) addCategory("Name is missing.");
    if (!category.description.trim()) addCategory("Description is missing.");
    if (Number(category.articleCount) === 0 && !blogCategoryLinks.some((item) => item.slug === category.slug)) addCategory("No published articles in it.");
  }

  return {
    findings,
    notes,
    checked: { articles: content.live.length, categories: new Set([...categories, ...blogCategoryLinks].map((item) => item.slug)).size, links },
  };
}
