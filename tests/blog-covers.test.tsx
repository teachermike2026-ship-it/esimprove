/** Every article has a picture: uploaded, or a drawn cover chosen from its address. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleArt } from "@/components/blog/article-art";
import type { DatabaseHandle } from "@/lib/db/client";
import { blogArticles, users } from "@/lib/db/schema";
import { listBlogCards } from "@/lib/blog-public";
import { EDITORIAL_ARTICLES } from "@/lib/editorial";
import { coverArt } from "@/lib/editorial/cover-art";
import { TRAVEL_GUIDES } from "@/lib/travel-guides";
import { makeTestDb } from "./helpers/db";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("@/lib/db/client", async (original) => ({ ...(await original<typeof import("@/lib/db/client")>()), getDb: async () => state.db }));

/** The eleven published admin articles that had no picture. */
const OLD: Record<string, string> = {
  "south-korea-esim-data-plans-guide": "korea",
  "china-hong-kong-macau-esim": "hongkong",
  "alipay-wechat-pay-china-esim": "payment",
  "usa-canada-mexico-esim": "northamerica",
  "usa-road-trip-esim-national-parks": "roadtrip",
  "japan-esim-vs-pocket-wifi": "pocketwifi",
  "japan-unlimited-esim": "unlimited",
  "thailand-esim-3-7-15-30-days": "calendar",
  "vietnam-esim-vs-airport-sim-card": "airport",
  "thailand-vietnam-esim": "islandhop",
  "install-esim-samsung-galaxy": "phonesettings",
};

describe("choosing the cover", () => {
  it("gives each old article without a picture its own drawing", () => {
    for (const [slug, theme] of Object.entries(OLD)) expect(coverArt({ slug, title: "" }).theme, slug).toBe(theme);
    const drawings = Object.keys(OLD).map((slug) => renderToStaticMarkup(<ArticleArt {...coverArt({ slug, title: "" })} />));
    expect(new Set(drawings).size).toBe(drawings.length);
  });

  it("agrees with the drawings the built-in articles already have", () => {
    for (const article of [...EDITORIAL_ARTICLES, ...TRAVEL_GUIDES]) expect(coverArt(article).theme, article.slug).toBe(article.art.theme);
  });

  it("uses the title when the address says nothing, and always finds a picture", () => {
    expect(coverArt({ slug: "a-guide", title: "Grèce : une eSIM à Athens" }).theme).toBe("greece");
    expect(coverArt({ slug: "", title: "دليل" })).toMatchObject({ theme: "travel", alt: expect.stringMatching(/\w/) });
  });
});

describe("where covers are shown", () => {
  let handle: DatabaseHandle;
  const add = async (slug: string, values: Partial<typeof blogArticles.$inferInsert> = {}) => {
    const [admin] = await handle.db.select({ id: users.id }).from(users).where(eq(users.email, "admin@demo.local"));
    await handle.db.insert(blogArticles).values({ id: `art_${slug}`, slug, title: `Title ${slug}`, excerpt: "", bodyHtml: "<p>x</p>", bodyText: "x", status: "published", publishedAt: new Date(), authorId: admin!.id, ...values });
  };
  beforeAll(async () => {
    handle = await makeTestDb();
    state.db = handle.db;
    await add("japan-unlimited-esim");
    await add("own-picture", { featuredImage: "/media/blog/x.png", featuredAlt: "Mine" });
    await add("greece-secret", { status: "draft", publishedAt: null });
  });
  afterAll(() => handle.close());

  it("the blog list draws a cover, but an uploaded picture wins", async () => {
    const cards = await listBlogCards(handle.db);
    expect(cards.every((card) => card.art || card.image)).toBe(true);
    expect(cards.find((card) => card.slug === "japan-unlimited-esim")!.art!.theme).toBe("unlimited");
    expect(cards.find((card) => card.slug === "own-picture")).toMatchObject({ art: null, image: { src: "/media/blog/x.png" } });
  });

  it("the article page shows the cover and gives it to Google and social networks", async () => {
    const { default: Page, generateMetadata } = await import("@/app/blog/[slug]/page");
    const props = { params: Promise.resolve({ slug: "japan-unlimited-esim" }) };
    const html = renderToStaticMarkup(await Page(props as Parameters<typeof Page>[0]));
    expect(html).toContain("blog-editorial-art");
    expect(html).toContain("Red torii gate");
    expect(html).toContain("/og/blog/japan-unlimited-esim");
    expect(JSON.stringify((await generateMetadata(props)).openGraph)).toContain("/og/blog/japan-unlimited-esim");
    const own = renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: "own-picture" }) } as Parameters<typeof Page>[0]));
    expect(own).toContain('src="/media/blog/x.png"');
    expect(own.split("blog-article-body")[0]).not.toContain("blog-editorial-art");
  });

  it("the social picture is a real PNG for published articles and never shows a draft", async () => {
    const { GET } = await import("@/app/og/blog/[slug]/route");
    const get = (slug: string) => GET(new Request("http://localhost/"), { params: Promise.resolve({ slug }) });
    const response = await get("japan-unlimited-esim");
    expect(response.headers.get("content-type")).toBe("image/png");
    expect([...new Uint8Array(await response.arrayBuffer()).slice(1, 4)]).toEqual([80, 78, 71]);
    expect((await get("japan-esim-travel-guide")).status).toBe(200);
    expect((await get("greece-secret")).status).toBe(404);
  });
});
