/** Fixes from the December 2026 SEO audit of esimprove.com. */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const locale = vi.hoisted(() => ({ value: "es" }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => locale.value }));

import { localizedMetadata } from "@/lib/i18n/metadata";
import { siteUrl } from "@/lib/config";

const base = siteUrl.replace(/\/+$/, "");

describe("SEO audit fixes", () => {
  it("lets every translated page be its own canonical, with hreflang to the others", async () => {
    for (const [code, prefix] of [["en", ""], ["es", "/es"], ["fr", "/fr"], ["ar", "/ar"]] as const) {
      locale.value = code;
      const meta = await localizedMetadata({ path: "/about", title: "About" });
      expect(meta.alternates?.canonical).toBe(`${base}${prefix}/about`);
      expect(meta.alternates?.languages).toMatchObject({ "x-default": `${base}/about` });
    }
  });

  it("sends public pages whole: no site-wide loading placeholder (it also caused soft 404s)", () => {
    expect(existsSync("app/loading.tsx")).toBe(false);
    for (const dir of ["app/portal", "app/admin"]) {
      expect(readFileSync(`${dir}/loading.tsx`, "utf8")).toContain("PageLoading");
    }
  });

  it("names the article on blog picture links", () => {
    expect(readFileSync("components/blog/blog-card.tsx", "utf8")).toMatch(/className="blog-tile-media"[^>]*aria-label=\{card\.title\}/);
  });
});
