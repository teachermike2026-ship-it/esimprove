import { rm } from "node:fs/promises";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { drawPicture, PICTURE_ICONS, pictureAlt, placeFigure, readPicture, type AgentPicture } from "@/lib/ai-agent/pictures";
import { articleSchema } from "@/lib/ai-agent/claude";
import { saveAgentDraft } from "@/lib/ai-agent/drafts";
import { checkBlogImage, isBlogMediaKey, readBlogImage } from "@/lib/blog-media";
import { GET } from "@/app/media/blog/[key]/route";
import { sanitizeBlogHtml } from "@/lib/sanitize";
import { blogArticles, users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { makeTestDb } from "./helpers/db";

const steps: AgentPicture = {
  kind: "steps",
  afterHeading: "On arrival",
  title: "Your first hour in Spain",
  items: [
    { icon: "plane", title: "Land", text: "Turn off flight mode." },
    { icon: "settings", title: "Choose the eSIM", text: "Pick it for mobile data & turn on its data roaming." },
    { icon: "map", title: "Go", text: "Open your map." },
  ],
};
const compare: AgentPicture = { ...steps, kind: "compare", afterHeading: "Which one", title: "Two choices", items: steps.items.slice(0, 2) };

const files: string[] = [];
afterAll(async () => {
  for (const key of files) await rm(path.join(process.cwd(), ".blog-media", key), { force: true });
});

describe("pictures the agent designs and the site draws", () => {
  it("draws every kind, in both directions, with all the words inside the picture", () => {
    for (const kind of ["steps", "compare", "checklist"]) {
      for (const rtl of [false, true]) {
        const { svg, width, height } = drawPicture(readPicture({ ...steps, kind })!, rtl);
        expect(svg.startsWith("<svg ")).toBe(true);
        expect(svg).toContain("&amp;");
        expect(svg).not.toMatch(/NaN|undefined|<script|href=/);
        for (const [, x, y] of svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"/g)) {
          expect(Number(x)).toBeGreaterThan(0);
          expect(Number(x)).toBeLessThan(width);
          expect(Number(y)).toBeLessThan(height);
        }
      }
    }
  });

  it("refuses what cannot be drawn well", () => {
    expect(readPicture({ ...steps, kind: "photo" })).toBeNull();
    expect(readPicture({ ...steps, kind: "constructor" })).toBeNull();
    expect(readPicture({ ...steps, items: steps.items.slice(0, 1) })).toBeNull();
    expect(readPicture({ ...steps, title: "x ".repeat(60) })).toBeNull();
    expect(readPicture({ ...steps, title: "A".repeat(30) })).toBeNull();
    expect(readPicture({ ...steps, items: [...steps.items, { icon: "map", title: "Long", text: "word ".repeat(40) }] })).toBeNull();
  });

  it("never lets words become code, and an unknown icon still gives a picture", () => {
    const picture = readPicture({ ...steps, items: [{ icon: "nothing", title: "a < b", text: 'x" onload="y' }, ...steps.items] })!;
    const { svg } = drawPicture(picture);
    expect(svg).toContain("a &lt; b");
    expect(svg).not.toContain('" onload="');
    expect(PICTURE_ICONS).not.toContain("nothing");
  });

  it("describes the picture for people who cannot see it", () => {
    expect(pictureAlt(steps)).toBe("Your first hour in Spain. 1. Land: Turn off flight mode. 2. Choose the eSIM: Pick it for mobile data & turn on its data roaming. 3. Go: Open your map.");
  });

  it("goes to its own section, and two pictures never share one", () => {
    const html = "<p>Intro</p><h2>A</h2><p>a</p><h2>B &amp; C</h2><p>b</p>";
    const one = placeFigure(html, "B & C", "<figure>1</figure>");
    expect(one).toBe(`${html}<figure>1</figure>`);
    expect(placeFigure(one, "B & C", "<figure>2</figure>")).toContain("<p>a</p><figure>2</figure><h2>B");
    expect(placeFigure("<p>x</p>", "B", "<figure>1</figure>")).toBe("<p>x</p><figure>1</figure>");
  });

  it("an answer without pictures is still a valid article", () => {
    const article = { title: "t", slug: "s", excerpt: "", seoTitle: "", metaDescription: "", countrySlug: "", bodyHtml: "<p>x</p>", faq: [], changes: [] };
    expect(articleSchema.parse(article).pictures).toBeUndefined();
    expect(articleSchema.parse({ ...article, pictures: [steps] }).pictures).toHaveLength(1);
  });

  it("saves the pictures in the draft, leaves out doubtful ones, and publishes nothing", async () => {
    const handle = await makeTestDb();
    const { db } = handle;
    const actorId = (await db.select({ id: users.id }).from(users).where(eq(users.email, "admin@demo.local")))[0]!.id;
    const priced = { ...compare, items: [{ icon: "shop", title: "Plan", text: "Only $5 today." }, steps.items[0]!] };
    const draft = async (pictures: AgentPicture[]) => {
      const saved = await saveAgentDraft(
        db,
        { title: "Picture test", slug: "picture-test", excerpt: "e", seoTitle: "s", metaDescription: "m", countrySlug: "", faq: [], changes: [], pictures,
          bodyHtml: "<p>Intro</p><h2>Which one</h2><p>a</p><h2>On arrival</h2><p>b</p>" },
        { actorId },
      );
      const [row] = await db.select().from(blogArticles).where(eq(blogArticles.id, saved.id));
      const keys = [...row!.bodyHtml.matchAll(/\/media\/blog\/([^"]+)"/g)].map((match) => match[1]!);
      files.push(...keys);
      return { saved, row: row!, keys };
    };

    const good = await draft([steps, compare, steps]);
    expect(good.row.status).toBe("draft");
    expect(good.keys).toHaveLength(2);
    expect(good.saved.notes.join(" ")).toContain("Added 2 drawn picture(s)");
    expect(good.row.bodyHtml).toMatch(/<p>b<\/p><figure class="blog-diagram"><img [^>]*alt="Your first hour in Spain\./);
    // The editor cleans the text on every save: the picture must survive it unchanged.
    expect(sanitizeBlogHtml(good.row.bodyHtml)).toBe(good.row.bodyHtml);

    const key = good.keys[0]!;
    expect(isBlogMediaKey(key)).toBe(true);
    expect(new TextDecoder().decode((await readBlogImage(key))!)).toContain("<svg ");
    const response = await GET(new Request(`http://localhost/media/blog/${key}`), { params: Promise.resolve({ key }) });
    expect(response.headers.get("content-type")).toBe("image/svg+xml");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");

    const bad = await draft([priced]);
    expect(bad.keys).toHaveLength(0);
    expect(bad.saved.notes.join(" ")).toContain("1 picture(s) were left out");
    await handle.close();
  });

  it("people still cannot upload SVG files", () => {
    expect(checkBlogImage(new TextEncoder().encode("<svg/>"), "image/svg+xml").ok).toBe(false);
  });
});
