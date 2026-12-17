import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { clarityProjectId, isClarityPrivatePath } from "@/lib/clarity";
import { fitTitle, MAX_TITLE_LENGTH, topCountryHeading, topCountrySeo } from "@/lib/destination-seo";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { locales } from "@/lib/i18n/config";
import { legalDoc } from "@/lib/legal-content";
import { buildLlmsFullTxt, buildLlmsTxt } from "@/lib/llms-txt";
import { buildContentSecurityPolicy } from "@/lib/security-headers";
import { englishUrls, submitAfterDeploy } from "@/netlify/functions/indexnow-after-deploy";
import type { DatabaseHandle } from "@/lib/db/client";
import { makeTestDb } from "./helpers/db";

const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8").replace(/\r\n/g, "\n");
const VALUES = { count: 55, price: "$2.09", minData: "100 MB", maxData: "Unlimited", minDays: 1, maxDays: 180 };
const TOP = ["china-mainland", "united-states", "japan", "thailand", "vietnam"];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("country page titles", () => {
  it("gives the five most searched countries their own title, description and heading", () => {
    for (const slug of TOP) {
      const seo = topCountrySeo(slug, "en", VALUES)!;
      expect(`${seo.title} | Esimprove`.length, slug).toBeLessThanOrEqual(60);
      expect(seo.description.length, slug).toBeGreaterThanOrEqual(120);
      expect(seo.description.length, slug).toBeLessThanOrEqual(160);
      expect(topCountryHeading(slug, "en")).toMatch(/eSIM/);
      expect(topCountrySeo(slug, "fr", VALUES)).toBeNull();
    }
    expect(topCountrySeo("peru", "en", VALUES)).toBeNull();
  });

  it("shortens titles Bing reported as too long", () => {
    const suffix = " | Esimprove";
    const t = (key: "dest.seoTitle" | "dest.seoTitleShort", country: string) =>
      dictionaries.en[key].replace("{country}", country).replace("{price}", "$12.09");
    for (const country of ["Saint Vincent and the Grenadines", "Singapore & Malaysia & Vietnam & Thailand & Indonesia", "Peru"]) {
      const { title, absolute } = fitTitle([t("dest.seoTitle", country), t("dest.seoTitleShort", country)], suffix);
      expect((absolute ? title : title + suffix).length, country).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
    }
  });

  it("answers the best-plan and WhatsApp questions in every language", () => {
    for (const locale of locales) {
      const words = dictionaries[locale] as Record<string, string>;
      for (const slot of ["{country}", "{week}", "{month}", "{value}"]) expect(words["dest.faqBestA"]).toContain(slot);
      expect(words["dest.faqWhatsappA"]!.length).toBeGreaterThan(60);
      expect(words["dest.faqWhatsappChina"]).toBeTruthy();
    }
  });
});

describe("llms.txt payment facts", () => {
  let handle: DatabaseHandle;
  beforeAll(async () => {
    handle = await makeTestDb();
  }, 180_000);
  afterAll(async () => handle.close());

  it("lists card and crypto, whatever the payment settings are", async () => {
    vi.stubEnv("WHOP_API_KEY", "");
    for (const text of [
      await buildLlmsTxt(handle.db, "https://esimprove.com"),
      await buildLlmsFullTxt(handle.db, "https://esimprove.com"),
    ]) {
      expect(text).toContain("- Payment methods: card and crypto.");
      expect(text).toContain("Apple Pay and Google Pay");
      expect(text).not.toMatch(/coming soon/i);
      expect(text).toContain("https://www.trustpilot.com/review/esimprove.com");
    }
  });

  it("never mentions USDT without cards in the country page answers, or cards as not available yet", () => {
    for (const locale of locales) {
      const words = dictionaries[locale] as Record<string, string>;
      expect(words["dest.faqDeliveryA"], locale).toContain("Apple Pay");
      expect(words["dest.faqDeliveryA"], locale).toContain("USDT");
    }
    expect(JSON.stringify(dictionaries.en)).not.toMatch(/card payments? (is|are|coming)[^"]*(soon|not available yet)/i);
  });
});

describe("Microsoft Clarity", () => {
  it("is off without a valid project id", async () => {
    expect(clarityProjectId({})).toBe("");
    expect(clarityProjectId({ CLARITY_PROJECT_ID: "bad id; script" })).toBe("");
    expect(clarityProjectId({ CLARITY_PROJECT_ID: "abcde12345" })).toBe("abcde12345");
    expect(buildContentSecurityPolicy({ nonce: "abc" })).not.toContain("clarity");
    const { proxy } = await import("@/proxy");
    const policy = async (path: string) =>
      (await proxy(new NextRequest(`http://localhost:3000${path}`))).headers.get("content-security-policy") ?? "";
    expect(await policy("/")).not.toContain("clarity");
    vi.stubEnv("CLARITY_PROJECT_ID", "abcde12345");
    expect(await policy("/")).toContain("https://*.clarity.ms");
    expect(await policy("/admin")).not.toContain("clarity");
  });

  it("never runs on pages with personal details or codes in the address", () => {
    for (const path of ["/checkout/success", "/orders/ES-1", "/login/reset", "/cart", "/verify-email", "/unsubscribe"]) {
      expect(isClarityPrivatePath(path), path).toBe(true);
    }
    for (const path of ["/", "/destinations/japan", "/plans", "/blog"]) expect(isClarityPrivatePath(path), path).toBe(false);
    const component = source("components/clarity.tsx");
    expect(component).toContain("readAppSessionAfterCheck() !== false");
    expect(component).toContain("if (!consented)");
    expect(component).toContain('ad_Storage: "denied", analytics_Storage: "granted"');
  });

  it("is named in the privacy and cookie policies only when on; Trustpilot always", () => {
    const base = { email: "contact@esimprove.com", ga4Configured: false };
    for (const locale of locales) {
      const text = (key: "privacy" | "cookies", on: boolean) => JSON.stringify(legalDoc(locale, key, { ...base, clarityConfigured: on }));
      expect(text("privacy", false)).toContain("Trustpilot");
      expect(text("privacy", false)).not.toContain("Clarity");
      expect(text("privacy", true)).toContain("Clarity");
      expect(text("cookies", true)).toContain("_clck, _clsk");
    }
  });
});

describe("IndexNow after a deploy", () => {
  const KEY = "synthetic-key-123";
  const env = { INDEXNOW_KEY: KEY, URL: "https://esimprove.com" };
  const event = { deploy: { context: "production" } };
  const sitemap =
    "<loc>https://esimprove.com</loc><loc>https://esimprove.com/fr</loc><loc>https://esimprove.com/destinations/france</loc><loc>https://esimprove.com/ar/plans</loc><loc>https://other.test/x</loc>";

  it("sends only English pages of this site", async () => {
    expect(englishUrls(sitemap, "https://esimprove.com")).toEqual(["https://esimprove.com", "https://esimprove.com/destinations/france"]);
    const calls: Array<{ url: string; body?: string }> = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body as string | undefined });
      if (url.endsWith("/indexnow-key.txt")) return new Response(KEY);
      if (url.endsWith("/sitemap.xml")) return new Response(sitemap);
      return new Response(null, { status: 202 });
    });
    expect(await submitAfterDeploy(event, env)).toBe("sent 2 pages: HTTP 202");
    const body = JSON.parse(calls.at(-1)!.body!);
    expect(calls.at(-1)!.url).toBe("https://api.indexnow.org/indexnow");
    expect(body).toMatchObject({ host: "esimprove.com", key: KEY, keyLocation: "https://esimprove.com/indexnow-key.txt" });
  });

  it("sends nothing from previews, without a key, or before the key file is live", async () => {
    const fetchSpy = vi.fn(async () => new Response("Not found", { status: 404 }));
    vi.stubGlobal("fetch", fetchSpy);
    expect(await submitAfterDeploy({ deploy: { context: "deploy-preview" } }, env)).toMatch(/^skipped/);
    expect(await submitAfterDeploy(event, { URL: env.URL })).toMatch(/^skipped/);
    expect(await submitAfterDeploy(event, { ...env, URL: "https://x.netlify.app" })).toMatch(/^skipped/);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await submitAfterDeploy(event, env)).toMatch(/^skipped/);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
