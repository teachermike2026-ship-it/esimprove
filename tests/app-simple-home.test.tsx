/**
 * Android app for first-time users: a simple home (one sentence, three steps,
 * "Where are you going?", Popular destinations, "Is my phone compatible?")
 * and a plan page that starts with the plan in plain words. App tabs only;
 * the website home and plan page are unchanged.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DestinationAutocomplete } from "@/components/home/destination-autocomplete";
import { I18nProvider } from "@/components/i18n-provider";
import { appDaysPhrase, appPlanKind, appPlanLine } from "@/lib/app-plan-line";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { createTranslator } from "@/lib/i18n/translate";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const LOCALES = ["en", "fr", "es", "ar"] as const;
const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");
const tFor = (locale: (typeof LOCALES)[number]) => createTranslator(getDictionary(locale) as Record<string, string>);
const strip = (text: string) => text.replace(/[⁦⁩]/g, "");

const KEYS = [
  "tagline", "stepsLabel", "step1", "step2Play", "step2", "step3", "searchTitle", "searchPlaceholder", "compatible",
  "planLine", "planLineDaily", "planLineUnlimited", "day1", "day2", "daysFew", "daysMany",
].map((key) => `appSimple.${key}`);

describe("simple wording in four languages", () => {
  it("has every text in en, fr, es and ar", () => {
    for (const locale of LOCALES) {
      const dictionary = getDictionary(locale) as Record<string, string>;
      for (const key of KEYS) expect(dictionary[key], `${locale} ${key}`).toBeTruthy();
    }
  });

  it("says what the app is in one short sentence, and the three steps", () => {
    const en = getDictionary("en") as Record<string, string>;
    expect(en["appSimple.tagline"]).toBe("Internet for your phone when you travel. No SIM card needed.");
    expect([en["appSimple.step1"], en["appSimple.step2Play"], en["appSimple.step3"]]).toEqual([
      "Choose your country",
      "Pay with Google Play",
      "Scan the QR code and go online",
    ]);
    expect(en["appSimple.searchTitle"]).toBe("Where are you going?");
    expect(en["appSimple.compatible"]).toBe("Is my phone compatible?");
  });

  it("keeps each line short", () => {
    for (const locale of LOCALES) {
      const dictionary = getDictionary(locale) as Record<string, string>;
      for (const key of KEYS) expect(dictionary[key].length, `${locale} ${key}`).toBeLessThanOrEqual(70);
    }
  });

  it("names no payment method other than Google Play", () => {
    const forbidden =
      /\bwhop\b|\busdt\b|crypto|cripto|\bvisa\b|master ?card|apple ?pay|google ?pay\b|paypal|wallet|portefeuille|billetera|بطاق|محفظ|كريبتو/i;
    for (const locale of LOCALES) {
      const dictionary = getDictionary(locale) as Record<string, string>;
      for (const key of KEYS) {
        const text = dictionary[key].replace(/\b(SIM cards?|cartes? SIM|tarjetas? SIM)\b/gi, "");
        expect(text, `${locale} ${key}`).not.toMatch(forbidden);
        expect(text, `${locale} ${key}`).not.toMatch(/\bcards?\b|\bcartes?\b|tarjetas?/i);
      }
    }
  });
});

describe("plan in plain words", () => {
  const plan = { data: "1000 MB", country: "Morocco", days: 7, kind: "data" as const };

  it("reads as one sentence in English", () => {
    expect(strip(appPlanLine(tFor("en"), plan))).toBe("1000 MB of internet in Morocco for 7 days");
    expect(strip(appPlanLine(tFor("en"), { ...plan, data: "100 MB" }))).toBe("100 MB of internet in Morocco for 7 days");
    expect(strip(appPlanLine(tFor("en"), { ...plan, days: 1 }))).toBe("1000 MB of internet in Morocco for 1 day");
  });

  it("reads naturally in French, Spanish and Arabic", () => {
    expect(strip(appPlanLine(tFor("fr"), { ...plan, country: "Maroc" }))).toBe("Maroc : 1000 MB d'internet pendant 7 jours");
    expect(strip(appPlanLine(tFor("es"), { ...plan, country: "Marruecos" }))).toBe("1000 MB de internet en Marruecos durante 7 días");
    expect(strip(appPlanLine(tFor("ar"), { ...plan, country: "المغرب" }))).toBe("1000 MB إنترنت في المغرب لمدة 7 أيام");
  });

  it("keeps the data amount left to right inside Arabic text", () => {
    expect(appPlanLine(tFor("ar"), plan)).toContain("⁦1000 MB⁩");
  });

  it("uses the right Arabic word for the number of days", () => {
    const t = tFor("ar");
    expect(appDaysPhrase(t, 1)).toBe("يوم واحد");
    expect(appDaysPhrase(t, 2)).toBe("يومين");
    expect(appDaysPhrase(t, 7)).toBe("7 أيام");
    expect(appDaysPhrase(t, 30)).toBe("30 يومًا");
    expect(appDaysPhrase(tFor("fr"), 1)).toBe("1 jour");
    expect(appDaysPhrase(tFor("es"), 15)).toBe("15 días");
  });

  it("says 'per day' for daily plans and 'unlimited' for unlimited ones", () => {
    expect(appPlanKind({ unlimited: false, features: ["1 GB per day, then reduced speed"] })).toBe("daily");
    expect(appPlanKind({ unlimited: false, features: ["Unlimited daily data"] })).toBe("unlimited");
    expect(appPlanKind({ unlimited: true, features: [] })).toBe("unlimited");
    expect(appPlanKind({ unlimited: false, features: ["Data-only plan"] })).toBe("data");
    expect(strip(appPlanLine(tFor("en"), { ...plan, data: "1 GB", kind: "daily" }))).toBe("1 GB of internet per day in Morocco for 7 days");
    expect(strip(appPlanLine(tFor("en"), { ...plan, kind: "unlimited" }))).toBe("Unlimited internet in Morocco for 7 days");
  });
});

describe("app home wiring", () => {
  const home = source("app/page.tsx");
  const intro = source("components/home/app-simple-home.tsx");

  it("shows the sentence and steps above the search box, and the phone check under Popular destinations", () => {
    const introAt = home.indexOf("<AppSimpleIntro />");
    const searchAt = home.indexOf('<DestinationSearch id="hero-search"');
    const popularAt = home.indexOf("<AppPopularDestinations destinations={appPopular} />");
    const compatAt = home.indexOf("<AppCompatibilityLink />");
    expect(introAt).toBeGreaterThan(0);
    expect(introAt).toBeLessThan(searchAt);
    expect(searchAt).toBeLessThan(popularAt);
    expect(popularAt).toBeLessThan(compatAt);
  });

  it("renders the app blocks hidden, so the website never shows them", () => {
    expect(intro.match(/data-app-only="block" hidden/g)).toHaveLength(2);
    expect(intro).toContain('href={href("/compatibility")}');
    expect(intro).toContain('t("appSimple.searchTitle")');
    expect(intro).toContain('role="heading" aria-level={1}');
  });

  it("says Google Play in step 2 only when the app sells through Google Play", () => {
    expect(intro).toContain('<span data-app-billing-play="">{t("appSimple.step2Play")}</span>');
    expect(intro).toContain('<span data-app-billing-other="">{t("appSimple.step2")}</span>');
  });
});

describe("app-only CSS", () => {
  const css = source("app/android-app-simple.css");
  const layout = source("app/layout.tsx");
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((rule) => rule.trim()).filter(Boolean);

  it("is loaded by the root layout", () => {
    expect(layout).toContain('import "./android-app-simple.css";');
  });

  it("hides the website's hero texts, counts and every other home section only in app tabs", () => {
    const hide = rules.find((rule) => rule.includes(".es-home > section:not(.es-hero)"))!;
    expect(hide).toContain("display: none !important");
    for (const part of [".es-home > section:not(.es-hero)", ".es-hero-badge", ".es-hero-title", ".es-hero-lead", ".es-hero-checks", ".es-hero-visual"]) {
      expect(hide).toContain(`html[data-android-app="1"] ${part}`);
    }
  });

  it("scopes every rule that hides, shows or resizes website parts to app tabs", () => {
    for (const rule of rules) {
      const selectors = rule.split("{")[0].split(",").map((s) => s.trim());
      const touchesWebsite = selectors.some((s) => /\.es-(home|hero|search)|\[data-web-only\]|\[data-app-only/.test(s));
      if (!touchesWebsite) continue;
      for (const selector of selectors) expect(selector, rule).toMatch(/^html\[data-android-app="1"\] /);
    }
  });

  it("shows app-only blocks and hides website-only ones in app tabs", () => {
    expect(css).toMatch(/html\[data-android-app="1"\] \[data-app-only="block"\]\[hidden\] \{\s*display: block !important;/);
    expect(css).toMatch(/html\[data-android-app="1"\] \[data-app-only="inline"\]\[hidden\] \{\s*display: inline !important;/);
    expect(css).toMatch(/html\[data-android-app="1"\] \[data-web-only\] \{\s*display: none !important;/);
  });
});

describe("plan page in the app", () => {
  const page = source("app/plans/[slug]/page.tsx");

  it("starts with the plan in plain words, and keeps the website title for the website", () => {
    expect(page).toMatch(/<h1>\s*<span data-web-only="">[\s\S]*?<\/span>\s*<span data-app-only="inline" hidden>\s*\{appPlanSentence\}/);
    expect(page).toContain("appPlanLine(t, {");
  });

  it("hides the long description and the three cards in the app, so the price and button come right after", () => {
    expect(page).toContain('<p className="lead" data-web-only="">');
    expect(page).toContain('<div className="plan-detail-stats" data-web-only="">');
    const sentence = page.indexOf("{appPlanSentence}");
    const buy = page.indexOf("<PlayBillingBuy productId={playProductId} />");
    expect(sentence).toBeGreaterThan(0);
    expect(buy).toBeGreaterThan(sentence);
    const between = page.slice(sentence, buy);
    for (const tag of between.match(/<(p|div|section|ul)\b[^>]*>/g) ?? []) {
      if (/^<(p|div)/.test(tag) && !/data-web-only|plan-detail-head|^<div>$/.test(tag)) {
        throw new Error(`Visible block between the sentence and the Google Play button: ${tag}`);
      }
    }
  });
});

describe("search box", () => {
  const render = (locale: (typeof LOCALES)[number]) =>
    renderToStaticMarkup(
      <I18nProvider locale={locale} dir={locale === "ar" ? "rtl" : "ltr"} dictionary={getDictionary(locale)}>
        <DestinationAutocomplete inputId="hero-search-input" placeholder="Search for destination" appPlaceholder="Type a country" destinations={[]} />
      </I18nProvider>,
    );

  it("keeps the website placeholder outside the app (server render)", () => {
    for (const locale of LOCALES) {
      const html = render(locale);
      expect(html).toContain('placeholder="Search for destination"');
      expect(html).not.toContain("Type a country");
    }
  });

  it("asks the hero search for the simple placeholder, not the bottom one", () => {
    const search = source("components/home/destination-search.tsx");
    expect(search).toContain('appPlaceholder={size === "hero" ? t("appSimple.searchPlaceholder") : undefined}');
    expect(source("components/home/destination-autocomplete.tsx")).toContain("placeholder={inApp && appPlaceholder ? appPlaceholder : placeholder}");
  });
});
