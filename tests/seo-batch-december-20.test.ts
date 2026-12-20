/** Article fixes of 20 December 2026: titles, country links, footer, prices of admin articles in the app. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hasPriceText, markAppPrices } from "@/lib/blog-app-prices";
import { EDITORIAL_ARTICLES } from "@/lib/editorial";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { TRAVEL_GUIDES } from "@/lib/travel-guides";

/** What the app leaves on screen: the marked elements are display:none. */
function inApp(html: string): string {
  const doc = html.replace(/<(br|img|hr)[^>]*>/g, "");
  let out = "";
  let hidden = 0;
  const stack: boolean[] = [];
  for (const [token] of doc.matchAll(/<[^>]*>|[^<]+/g)) {
    if (token.startsWith("</")) hidden -= stack.pop() ? 1 : 0;
    else if (token.startsWith("<")) {
      const marked = token.includes("data-app-price");
      stack.push(marked);
      hidden += marked ? 1 : 0;
    } else if (!hidden) out += token;
  }
  expect(stack).toHaveLength(0);
  return out;
}
const withoutMarks = (html: string) => html.replace(/<span data-app-price="">([\s\S]*?)<\/span>/g, "$1").replaceAll(' data-app-price=""', "");

describe("built-in guides", () => {
  it("keeps every SEO title at 60 characters or less", () => {
    for (const item of [...EDITORIAL_ARTICLES, ...TRAVEL_GUIDES]) expect(item.seoTitle.length, item.slug).toBeLessThanOrEqual(60);
  });

  it("links every guide to at least one country page", () => {
    for (const item of [...EDITORIAL_ARTICLES, ...TRAVEL_GUIDES]) {
      expect(JSON.stringify(item.body), item.slug).toMatch(/\/(destinations|regions)\/[a-z-]+/);
    }
  });
});

describe("footer", () => {
  it("names no country", async () => {
    for (const locale of ["en", "es", "fr", "ar"] as const) {
      const dictionary = (await getDictionary(locale)) as unknown as Record<string, string>;
      expect(dictionary["footer.legalText"]).toContain("ESIMPROVE");
      expect(dictionary["footer.legalText"]).not.toMatch(/Vietnam|فيتنام|·/);
    }
  });
});

describe("admin articles in the app", () => {
  it("hides only the sentence with the price", () => {
    const html = '<p><strong>Buy one eSIM. It costs <a href="/plans/x">$10.09</a> for 5 GB.</strong> It works in three places. Two cost $8.</p>';
    const marked = markAppPrices(html);
    expect(inApp(marked)).toContain("Buy one eSIM.");
    expect(inApp(marked)).toContain("It works in three places.");
    expect(inApp(marked)).not.toContain("$");
    expect(withoutMarks(marked)).toBe(html);
  });

  it("hides price tables, priced list items, their introduction and an empty heading", () => {
    const html =
      '<h2>Which networks?</h2><p>AIS and True.</p><h2>What does it cost?</h2><p>For example:</p><ul><li>1 GB: $3.09</li><li>3 GB: $5.09</li></ul>' +
      '<div class="blog-table-scroll"><table class="blog-table"><tbody><tr><th>1 GB</th><td>$3.09</td></tr></tbody></table></div><h2>Tips</h2><ul><li>Use Wi-Fi.</li><li>Pay $1.</li></ul>';
    const marked = markAppPrices(html);
    expect(inApp(marked)).toBe("Which networks?AIS and True.TipsUse Wi-Fi.");
    expect(withoutMarks(marked)).toBe(html);
  });

  it("leaves text without prices alone and never shows a price from broken markup", () => {
    const plain = "<p>No price <em>here</em>.</p>";
    expect(markAppPrices(plain)).toBe(plain);
    expect(markAppPrices("<p>Only <b>$3.09</p>")).toMatch(/^<div data-app-price="">/);
    expect(hasPriceText("250,000 VND and 10 Mbps")).toBe(false);
  });

  it("is used by the article page, also for the summary and the FAQ", () => {
    const page = readFileSync("app/blog/[slug]/page.tsx", "utf8");
    expect(page).toContain("__html: markAppPrices(demoteBodyH1(article.bodyHtml))");
    expect(page.match(/data-app-price=\{hasPriceText\(/g)).toHaveLength(2);
  });
});
