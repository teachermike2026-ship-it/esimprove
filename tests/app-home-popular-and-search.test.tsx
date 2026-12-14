/**
 * Android app home "Popular destinations" (Google Play prices only) and the
 * destination search dropdown (website and app). The website home page is
 * unchanged apart from the dropdown: the popular list renders nothing outside
 * the app.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppPopularDestinations } from "@/components/home/app-popular-destinations";
import { DestinationAutocomplete } from "@/components/home/destination-autocomplete";
import { I18nProvider } from "@/components/i18n-provider";
import {
  destinationSearchNames,
  normalizeSearchText,
  suggestDestinations,
  type SearchDestination,
} from "@/lib/destination-search";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { playCountries, playCountryCodes, productAreaCode, touristRank } from "@/lib/play-billing/app-destinations";
import { playCatalogueProductIds } from "@/lib/play-billing/play-catalogue";
import { PLAY_COUNTRY_RANKING } from "@/lib/play-billing/selection";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const LOCALES = ["en", "fr", "es", "ar"] as const;
const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");
const render = (node: React.ReactNode, locale: (typeof LOCALES)[number] = "en") =>
  renderToStaticMarkup(
    <I18nProvider locale={locale} dir={locale === "ar" ? "rtl" : "ltr"} dictionary={getDictionary(locale)}>
      {node}
    </I18nProvider>,
  );

const entry = (code: string, app = true): SearchDestination => ({
  slug: code.toLowerCase(),
  code,
  label: new Intl.DisplayNames(["en"], { type: "region" }).of(code)!,
  names: destinationSearchNames(code, new Intl.DisplayNames(["en"], { type: "region" }).of(code)!),
  app,
  rank: touristRank(code),
});
const LIST = ["FR", "ES", "US", "GB", "TR", "MA", "AE", "DE", "NL", "AT", "IT", "JP", "AU", "AR", "SA"].map((code) =>
  entry(code, code !== "AU"),
);
const codes = (typed: string, options?: { appOnly?: boolean }) => suggestDestinations(LIST, typed, options).map((d) => d.code);

describe("countries sold in the app", () => {
  it("are the Play list's countries: the tourist ranking first, then the rest alphabetically", () => {
    const countries = playCountries();
    expect(countries.slice(0, 6).map((c) => c.code)).toEqual(["FR", "ES", "US", "CN", "TR", "IT"]);
    const ranking = PLAY_COUNTRY_RANKING.map((code) => code.toUpperCase());
    const positions = countries.map((c) => ranking.indexOf(c.code));
    const ranked = positions.filter((p) => p >= 0);
    expect(positions.slice(0, ranked.length)).toEqual(ranked);
    expect([...ranked].sort((a, b) => a - b)).toEqual(ranked);
    const rest = countries.slice(ranked.length).map((c) => c.code);
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.every((code) => !ranking.includes(code))).toBe(true);
    expect([...rest].sort()).toEqual(rest);
  });

  it("carry exactly their own Play product IDs", () => {
    const all = playCatalogueProductIds();
    for (const country of playCountries()) {
      expect(country.productIds.length).toBeGreaterThan(0);
      for (const id of country.productIds) {
        expect(all.has(id)).toBe(true);
        expect(productAreaCode(id)).toBe(country.code.toLowerCase());
      }
    }
    expect(playCountryCodes().has("FR")).toBe(true);
    expect(playCountryCodes().has("EU")).toBe(false);
  });
});

describe("destination search matching", () => {
  it("normalizes accents, case, punctuation and Arabic letter variants", () => {
    expect(normalizeSearchText("Türkiye")).toBe("turkiye");
    expect(normalizeSearchText("U.S.A.")).toBe("usa");
    expect(normalizeSearchText("États-Unis")).toBe("etats unis");
    expect(normalizeSearchText("الإمارات")).toBe(normalizeSearchText("الامارات"));
    expect(normalizeSearchText("السعوديّة")).toBe(normalizeSearchText("السعوديه"));
  });

  it("waits for two letters", () => {
    expect(codes("")).toEqual([]);
    expect(codes("f")).toEqual([]);
    expect(codes("fr")[0]).toBe("FR");
  });

  it.each([
    ["usa", "US"],
    ["UK", "GB"],
    ["maroc", "MA"],
    ["المغرب", "MA"],
    ["Turkey", "TR"],
    ["Türkiye", "TR"],
    ["turquie", "TR"],
    ["Espagne", "ES"],
    ["España", "ES"],
    ["Alemania", "DE"],
    ["etats", "US"],
    ["إسبانيا", "ES"],
    ["اليابان", "JP"],
  ])("finds %s", (typed, code) => {
    expect(codes(typed)[0]).toBe(code);
  });

  it("lists starts-with matches before contains matches", () => {
    // "al": Alemania starts with it; Australia, Italia and Wales only contain it.
    const result = codes("al");
    expect(result[0]).toBe("DE");
    expect(result).toEqual(expect.arrayContaining(["IT", "AU"]));
    expect(result.indexOf("DE")).toBeLessThan(result.indexOf("IT"));
  });

  it("inside the app, lists only countries sold in the app", () => {
    expect(codes("austr")).toContain("AU");
    expect(codes("austr", { appOnly: true })).not.toContain("AU");
  });

  it("lists at most eight suggestions", () => {
    expect(suggestDestinations(LIST, "a").length).toBe(0);
    expect(suggestDestinations(LIST, "an").length).toBeLessThanOrEqual(8);
  });
});

describe("Google Play prices for the popular list", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks getDetails in batches of 20, caches for the visit and picks the cheapest", async () => {
    const store = new Map<string, string>();
    const calls: string[][] = [];
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
      },
      getDigitalGoodsService: async () => ({
        getDetails: async (ids: string[]) => {
          calls.push(ids);
          return ids.map((itemId, index) => ({ itemId, price: { currency: "USD", value: (9 - (index % 7)).toFixed(2) } }));
        },
      }),
    });
    vi.stubGlobal("document", { documentElement: { getAttribute: () => "play" } });
    const { cheapestPlayPrice, fetchPlayPrices, playPricesAvailable, PLAY_PRICE_CACHE_KEY } = await import(
      "@/lib/play-billing/client-prices"
    );
    expect(playPricesAvailable()).toBe(true);
    const ids = Array.from({ length: 45 }, (_, i) => `esim_fr_${i}_7`);
    const prices = await fetchPlayPrices(ids);
    expect(calls.map((c) => c.length)).toEqual([20, 20, 5]);
    expect(prices.size).toBe(45);
    expect(store.has(PLAY_PRICE_CACHE_KEY)).toBe(true);
    await fetchPlayPrices(ids.slice(0, 10));
    expect(calls.length).toBe(3);
    expect(cheapestPlayPrice(prices.values())).toEqual({ currency: "USD", value: "3.00" });
    expect(cheapestPlayPrice([])).toBeNull();
  });
});

describe("home page wiring", () => {
  const home = source("app/page.tsx");
  const card = source("components/home/app-popular-destinations.tsx");

  it("puts Popular destinations right under the hero search box", () => {
    expect(home).toContain(
      '<DestinationSearch id="hero-search" destinations={searchDestinations} />\n            <AppPopularDestinations destinations={appPopular} />',
    );
    expect(home).toMatch(/playCountries\(\)[\s\S]*?\.slice\(0, 10\)/);
    expect(card).toContain('href={href("/destinations")}');
    expect(card).toContain('t("appHome.viewAll")');
  });

  it("shows only Google Play prices: no website price in the popular list", () => {
    expect(card).not.toMatch(/priceMinor|formatMoney|fromPrice\b(?!")/);
    expect(home).not.toMatch(/appPopular[\s\S]{0,400}fromPriceMinor/);
    expect(card).toContain("fetchPlayPrices(destination.productIds)");
  });

  for (const locale of LOCALES) {
    it(`${locale}: the popular list renders nothing on the server (website unchanged)`, () => {
      const html = render(
        <AppPopularDestinations destinations={[{ code: "FR", slug: "france", name: "France", productIds: ["esim_fr_1_7"] }]} />,
        locale,
      );
      expect(html).toBe("");
    });

    it(`${locale}: the search field is an accessible combobox with a listbox`, () => {
      const html = render(<DestinationAutocomplete inputId="hero-search-input" placeholder="Search" destinations={LIST} />, locale);
      expect(html).toContain('role="combobox"');
      expect(html).toContain('aria-autocomplete="list"');
      expect(html).toContain('aria-expanded="false"');
      expect(html).toMatch(/aria-controls="[^"]+-listbox"/);
      expect(html).toContain('role="listbox"');
      expect(html).toContain('name="q"');
      expect(html).toContain('role="status"');
      expect(html).not.toContain("<datalist");
    });

    it(`${locale}: has the new texts`, () => {
      const dict = getDictionary(locale) as Record<string, string>;
      for (const key of [
        "appHome.popularTitle",
        "appHome.fromPrice",
        "appHome.viewAll",
        "destinationSearch.listLabel",
        "destinationSearch.count",
        "destinationSearch.none",
      ]) {
        expect(dict[key], `${locale} ${key}`).toBeTruthy();
      }
      expect(dict["appHome.fromPrice"]).toContain("{price}");
      expect(dict["destinationSearch.count"]).toContain("{count}");
    });
  }

  it("keyboard: arrows move, Enter opens the highlighted destination, Escape closes", () => {
    const autocomplete = source("components/home/destination-autocomplete.tsx");
    for (const key of ['"ArrowDown"', '"ArrowUp"', '"Enter"', '"Escape"']) expect(autocomplete).toContain(key);
    expect(autocomplete).toContain("aria-activedescendant");
    expect(autocomplete).toContain("appOnly: inApp");
  });
});
