/** The owner asked to remove the "not a registered company" wording from the site and app. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const FILES = [
  "lib/i18n/dictionaries/en.ts",
  ...["es", "fr", "ar"].flatMap((l) => [`lib/i18n/dictionaries/${l}/common.ts`, `lib/i18n/dictionaries/${l}/content.ts`]),
  ...["en", "es", "fr", "ar"].map((l) => `lib/legal-content/${l}.ts`),
  "lib/legal-profile.ts",
  "lib/llms-txt.ts",
  "components/legal-document.tsx",
];
const WORDING =
  /registered company|notRegistered|NOT_A_REGISTERED|sociedad registrada|empresa registrada|société immatriculée|entreprise enregistrée|شركة مسج/i;

describe("no 'not a registered company' wording", () => {
  it.each(FILES)("%s", (file) => {
    expect(readFileSync(file, "utf8")).not.toMatch(WORDING);
  });
});
