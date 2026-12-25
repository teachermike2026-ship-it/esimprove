import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

describe("country pages", () => {
  const page = source("app/destinations/[slug]/page.tsx");
  const at = (part: string) => {
    expect(page.split(part), part).toHaveLength(2);
    return page.indexOf(part);
  };

  it("show the plans right under the title and the information boxes last", () => {
    const order = [
      "<section className={`card destination-hero",
      'aria-labelledby="destination-plans"',
      "{destinationDescription}</p>",
      'aria-labelledby="destination-install"',
      'aria-labelledby="destination-faq"',
      'aria-labelledby="region-more"',
      '<section className="section dest-facts"',
    ].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("keep the app's own order: the quick facts stay under the title there", () => {
    const css = source("app/android-app-ui.css");
    expect(css).toMatch(/html\[data-android-app="1"\] main > \.dest-facts \{\s*order: -1;/);
    expect(css).toMatch(/> :is\(nav, \.destination-hero\) \{\s*order: -2;/);
  });
});
