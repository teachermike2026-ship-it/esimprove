import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getDictionary } from "@/lib/i18n/dictionaries";

const ROOT = join(__dirname, "..");

describe("Arabic layout fixes", () => {
  it("guide text (English in every locale) is marked lang=en dir=ltr, so RTL pages keep its full stops in place", () => {
    const page = readFileSync(join(ROOT, "app/guides/[slug]/page.tsx"), "utf8");
    expect(page).toMatch(/<p className="lead" lang="en" dir="ltr">\s*\{guide\.summary\}/);
    expect(page).toContain('<section key={section.heading} lang="en" dir="ltr">');
  });

  it("the Arabic compatibility heading has no prefix that can be left alone on a line", () => {
    const title = getDictionary("ar")["compatibility.title"];
    expect(title).toBe("هل يدعم هاتفك eSIM؟");
    expect(title).not.toMatch(/لـ\s/);
  });
});
