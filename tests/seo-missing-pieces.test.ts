import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/i18n/server", () => ({
  getI18n: async () => ({ locale: "en" }),
  getLocale: async () => "en",
}));

import { blogMetadata } from "@/lib/blog-seo";
import { fitDescription, MAX_DESCRIPTION_LENGTH } from "@/lib/destination-seo";

const input = { path: "/blog", title: "Blog", description: "Guides" };

describe("share picture on blog pages", () => {
  it("uses the site's picture when the page has none", async () => {
    const meta = await blogMetadata(input);
    expect(meta.openGraph?.images).toMatchObject([{ url: "/og.png", width: 1200, height: 630 }]);
    expect(meta.twitter?.images).toMatchObject([{ url: "/og.png" }]);
  });

  it("keeps a page's own picture, on Twitter too", async () => {
    const meta = await blogMetadata({ ...input, openGraph: { images: ["/own.png"] } });
    expect(meta.openGraph?.images).toEqual(["/own.png"]);
    expect(meta.twitter?.images).toEqual(["/own.png"]);
  });
});

describe("country page descriptions", () => {
  it("leaves a short text alone", () => {
    expect(fitDescription("Compare 3 plans from $4.09. QR code online.")).toBe("Compare 3 plans from $4.09. QR code online.");
  });

  it("drops whole sentences from the end, never a price", () => {
    const first = `Compare 3 prepaid ${"Singapore & Malaysia & ".repeat(5)}eSIM plans from $4.09: 1 GB to 10 GB.`;
    const long = `${first} Delivered online with a QR code within minutes.`;
    expect(long.length).toBeGreaterThan(MAX_DESCRIPTION_LENGTH);
    expect(fitDescription(long)).toBe(first);
  });

  it("keeps the first sentence even when it is too long", () => {
    const only = `Compare ${"a very long place name ".repeat(12)}plans.`;
    expect(fitDescription(only)).toBe(only);
  });
});

describe("heading levels do not jump from h1 to h3", () => {
  it.each(["components/home/phone-showcase.tsx", "app/destinations/page.tsx", "app/plans/page.tsx"])("%s has a hidden h2", (file) => {
    const source = readFileSync(file, "utf8");
    const heading = source.indexOf('<h2 className="visually-hidden">');
    expect(heading).toBeGreaterThan(source.indexOf("<h1"));
    expect(heading).toBeLessThan(file.startsWith("components") ? source.indexOf("<h3") : source.length);
  });
});
