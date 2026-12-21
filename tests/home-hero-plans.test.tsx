/** Website home page: plan cards under the search bar. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeroPlans } from "@/components/home/hero-plans";
import { I18nProvider } from "@/components/i18n-provider";
import { clientDictionary, isClientText } from "@/lib/i18n/client-dictionary";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { HOME_PLAN_CARDS, homePlanCards, type HomePlanCard } from "@/lib/home-plans";

const place = (countryCode: string, over: Record<string, unknown> = {}) => ({
  slug: `slug-${countryCode.toLowerCase()}`,
  name: countryCode,
  countryCode,
  planCount: 3,
  fromPriceMinor: 450,
  ...over,
});

const draw = (cards: HomePlanCard[]) =>
  renderToStaticMarkup(
    <I18nProvider locale="en" dir="ltr" dictionary={clientDictionary(dictionaries.en)}>
      <HeroPlans cards={cards} />
    </I18nProvider>,
  );

describe("plan cards under the home search bar", () => {
  it("skips destinations without plans or a price", () => {
    const cards = homePlanCards(
      [place("FR"), place("ES", { planCount: 0 }), place("IT", { fromPriceMinor: null })],
      "en",
    );
    expect(cards.map((card) => card.slug)).toEqual(["slug-fr"]);
    expect(cards[0]).toMatchObject({ name: "France", scope: "countries", flags: ["FR"], fromPriceMinor: 450 });
  });

  it("limits each tab and puts the widest region first", () => {
    const codes = ["FR", "ES", "IT", "US", "GB", "DE", "JP", "TH", "TR", "GR", "PT", "MX"];
    const cards = homePlanCards(
      [
        ...codes.map((code) => place(code)),
        place("AS-2", { name: "Asia", coverage: ["JP", "TH"] }),
        place("EU-3", { name: "Europe", coverage: ["DE", "FR", "ES"] }),
        place("GL-120", { name: "Global", coverage: ["FR"] }),
      ],
      "en",
    );
    expect(cards.filter((card) => card.scope === "countries")).toHaveLength(HOME_PLAN_CARDS);
    expect(cards.filter((card) => card.scope === "regions").map((card) => card.slug)).toEqual(["slug-eu-3", "slug-as-2"]);
    expect(cards.filter((card) => card.scope === "regions")[0]!.flags).toHaveLength(2);
    expect(cards.find((card) => card.scope === "global")!.flags).toEqual([]);
  });

  it("links each card to its page, with the website price, and one tab per kind", () => {
    const html = draw(
      homePlanCards([place("FR"), place("EU-3", { name: "Europe", coverage: ["FR"] })], "en"),
    );
    expect(html).toContain('href="/destinations/slug-fr"');
    expect(html).toMatch(/data-app-price="">[^<]*4\.50/);
    expect(html).not.toContain("slug-eu-3");
    expect(html.match(/aria-pressed/g)).toHaveLength(2);
  });

  it("uses only texts the browser receives", () => {
    const code = readFileSync("components/home/hero-plans.tsx", "utf8");
    const keys = [...code.matchAll(/"((?:appStore|appShop|home|catalog)\.[\w.]+)"/g)].map((match) => match[1]!);
    expect(keys).toContain("appStore.fromPrice");
    expect(keys.filter((key) => !isClientText(key))).toEqual([]);
  });

  it("shows nothing without cards", () => {
    expect(draw([])).toBe("");
  });
});
