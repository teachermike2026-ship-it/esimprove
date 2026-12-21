/** Website home page: the app's landmark picture beside the headline. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeroGlobe } from "@/components/home/hero-globe";

const read = (file: string) => readFileSync(file, "utf8");

describe("landmark picture on the website", () => {
  it("keeps its room from the start and is hidden from screen readers", () => {
    expect(renderToStaticMarkup(<HeroGlobe />)).toBe('<div class="es-hero-globe" aria-hidden="true"></div>');
    expect(read("components/home/hero-globe.css")).toMatch(/width: calc\(218px[\s\S]*height: calc\(266px/);
  });

  it("uses the app's own drawing, late, and never inside the app", () => {
    const code = read("components/home/hero-globe.tsx");
    expect(code).toContain('import("@/components/app-shop/store-globe")');
    expect(code).not.toMatch(/^import (?!type)[^\n]*store-globe/m);
    expect(code).toContain("if (isAndroidAppSession()) return;");
    expect(code).toContain("requestIdleCallback");
  });

  it("stands after the search box, so the search is never pushed down on phones", () => {
    const home = read("app/page.tsx");
    expect(home.indexOf("<HeroGlobe />")).toBeGreaterThan(home.indexOf('<DestinationSearch id="hero-search"'));
    expect(home.indexOf("<HeroGlobe />")).toBeLessThan(home.indexOf('className="es-hero-visual"'));
  });
});
