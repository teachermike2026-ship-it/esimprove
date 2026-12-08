/**
 * Android app (TWA) readiness: Digital Asset Links, web app manifest, and the
 * service worker's "static assets only, never HTML" rules.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ANDROID_PACKAGE_NAME,
  PLAY_APP_SIGNING_SHA256_FINGERPRINTS,
  androidPurchaseMode,
  assetLinksStatements,
  validFingerprints,
} from "@/lib/android-app";
import { GET as assetLinksGET } from "@/app/api/assetlinks/route";
import manifest from "@/app/manifest";
import { buildContentSecurityPolicy } from "@/lib/security-headers";

// Synthetic, well-formed fingerprint used only in tests (not a real key).
const SYNTHETIC = Array.from({ length: 32 }, (_, i) => (i % 16).toString(16).toUpperCase().repeat(2)).join(":");

describe("Digital Asset Links", () => {
  const saved = process.env.ANDROID_SHA256_CERT_FINGERPRINTS;
  afterEach(() => {
    if (saved === undefined) delete process.env.ANDROID_SHA256_CERT_FINGERPRINTS;
    else process.env.ANDROID_SHA256_CERT_FINGERPRINTS = saved;
  });

  it("ships no fingerprint in the committed config (owner must provide the Play one)", () => {
    expect(PLAY_APP_SIGNING_SHA256_FINGERPRINTS).toEqual([]);
    expect(ANDROID_PACKAGE_NAME).toBe("com.esimprove.app");
  });

  it("serves an empty statement list until a real fingerprint is configured", async () => {
    delete process.env.ANDROID_SHA256_CERT_FINGERPRINTS;
    const response = assetLinksGET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/application\/json/);
    expect(response.headers.get("X-Asset-Links-Status")).toBe("unconfigured");
    expect(await response.json()).toEqual([]);
  });

  it("drops malformed fingerprints instead of publishing them", () => {
    expect(validFingerprints(["REPLACE_ME", "AB:CD", "", `${SYNTHETIC}:00`])).toEqual([]);
    expect(validFingerprints([SYNTHETIC.toLowerCase(), ` ${SYNTHETIC} `])).toEqual([SYNTHETIC]);
    expect(assetLinksStatements({ ANDROID_SHA256_CERT_FINGERPRINTS: "placeholder" })).toEqual([]);
  });

  it("publishes the handle_all_urls statement for the package once configured", async () => {
    process.env.ANDROID_SHA256_CERT_FINGERPRINTS = `${SYNTHETIC}, not-a-fingerprint`;
    const body = await assetLinksGET().json();
    expect(body).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.esimprove.app",
          sha256_cert_fingerprints: [SYNTHETIC],
        },
      },
    ]);
  });

  it("is reachable at /.well-known/assetlinks.json through a rewrite", () => {
    const config = readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
    expect(config).toMatch(/source: "\/\.well-known\/assetlinks\.json",\s*destination: "\/api\/assetlinks"/);
  });
});

describe("purchase mode switch", () => {
  it("defaults to the current in-app checkout", () => {
    expect(androidPurchaseMode({})).toBe("in_app");
    expect(androidPurchaseMode({ ANDROID_APP_PURCHASE_MODE: "bogus" })).toBe("in_app");
    expect(androidPurchaseMode({ ANDROID_APP_PURCHASE_MODE: " Website_Only " })).toBe("website_only");
  });
});

describe("web app manifest", () => {
  const m = manifest();

  it("has the fields Chrome installability and Bubblewrap need", () => {
    expect(m.name).toBeTruthy();
    expect(m.short_name).toBeTruthy();
    expect(m.start_url).toBe("/");
    expect(m.scope).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.lang).toBe("en");
  });

  it("lists 192/512 icons and a maskable icon that exist in public/", () => {
    const icons = m.icons ?? [];
    expect(icons.some((i) => i.sizes === "192x192" && i.purpose === "any")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "any")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
    for (const icon of icons) {
      const file = readFileSync(path.join(process.cwd(), "public", icon.src));
      // PNG signature
      expect(file.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    }
  });

  it("shortcuts point to same-origin pages", () => {
    const urls = (m.shortcuts ?? []).map((s) => s.url);
    expect(urls).toEqual(expect.arrayContaining(["/portal", "/compatibility"]));
    for (const url of urls) expect(url.startsWith("/")).toBe(true);
  });
});

describe("service worker", () => {
  const sw = readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");

  it("caches only allowlisted static prefixes", () => {
    const match = sw.match(/const STATIC_PREFIXES = \[([^\]]*)\]/);
    expect(match).not.toBeNull();
    const prefixes = [...(match?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(prefixes).toEqual(["/_next/static/", "/flags/", "/brand/", "/icons/"]);
    for (const forbidden of ["/api", "/portal", "/checkout", "/orders", "/admin", "/login", "/_next/image"]) {
      expect(prefixes.some((p) => p.startsWith(forbidden))).toBe(false);
    }
  });

  it("never caches navigations, non-GET requests or RSC payloads", () => {
    const navigateBlock = sw.slice(sw.indexOf("async function networkOnlyWithOfflineFallback"));
    const body = navigateBlock.slice(0, navigateBlock.indexOf("\n}\n"));
    expect(body).not.toMatch(/cache\.put|\.put\(/);
    expect(sw).toMatch(/request\.method !== "GET"\) return;/);
    expect(sw).toMatch(/request\.headers\.get\("RSC"\)/);
    expect(sw).toMatch(/url\.origin !== self\.location\.origin\) return;/);
    // The only cache.put sits in cacheFirst, used for static assets.
    expect(sw.match(/cache\.put\(/g)?.length).toBe(1);
  });

  it("offline page is static and contains no scripts or account links", () => {
    const html = readFileSync(path.join(process.cwd(), "public", "offline.html"), "utf8");
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/href="\/(portal|checkout|orders|admin|login)/);
    expect(html).toMatch(/<html lang="en">/);
  });

  it("needs no CSP change: worker-src and manifest-src already allow self", () => {
    const csp = buildContentSecurityPolicy({ nonce: "abc" });
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("manifest-src 'self'");
  });

  it("is never served from the HTTP cache", () => {
    const config = readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
    expect(config).toMatch(/source: "\/sw\.js",[\s\S]*?no-cache, no-store, must-revalidate/);
  });
});

describe("account deletion (Play: in-app path + public web resource)", () => {
  const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

  it("public page exists, needs no sign-in and starts the existing deletion request", () => {
    const page = read("app/delete-account/page.tsx");
    expect(page).toContain("ACCOUNT_DELETION_REQUEST_PATH");
    expect(page).not.toMatch(/requireUser|requireAdmin/);
  });

  it("portal profile shows a visible Delete my account entry", () => {
    const profile = read("app/portal/profile/page.tsx");
    expect(profile).toContain('t("profile.deleteCta")');
    expect(profile).toContain("ACCOUNT_DELETION_REQUEST_PATH");
  });

  it("deep link preselects the deletion request type", async () => {
    const { ACCOUNT_DELETION_REQUEST_PATH, privacyRequestTypeFrom } = await import("@/lib/account-deletion");
    expect(ACCOUNT_DELETION_REQUEST_PATH).toBe("/privacy/request?type=deletion");
    expect(privacyRequestTypeFrom("deletion")).toBe("deletion");
    expect(privacyRequestTypeFrom(["deletion", "access"])).toBe("deletion");
    expect(privacyRequestTypeFrom("drop table")).toBeUndefined();
    expect(privacyRequestTypeFrom(undefined)).toBeUndefined();
    // Server components must not call helpers from "use client" modules.
    const page = read("app/privacy/request/page.tsx");
    expect(page).toMatch(/import \{ privacyRequestTypeFrom \} from "@\/lib\/account-deletion"/);
  });

  it("names the app, what is deleted, what is kept and the timing in every language", async () => {
    const { dictionaries } = await import("@/lib/i18n/dictionaries");
    for (const [locale, dictionary] of Object.entries(dictionaries)) {
      expect(dictionary["deleteAccount.heading"], locale).toContain("Esimprove");
      for (const key of ["deleteAccount.deletedTitle", "deleteAccount.keptTitle", "deleteAccount.timingBody"] as const) {
        expect(dictionary[key], `${locale} ${key}`).toBeTruthy();
      }
    }
  });
});

describe("manual eSIM install values", () => {
  it("splits a standard activation string into SM-DP+ address and code", async () => {
    const { splitLpa } = await import("@/lib/esim-lpa");
    expect(splitLpa("LPA:1$smdp.example.com$ABC-123")).toEqual({ smdp: "smdp.example.com", code: "ABC-123" });
    expect(splitLpa("lpa:1$rsp.example.net:443$K2$1.2.3")).toEqual({ smdp: "rsp.example.net:443", code: "K2" });
  });

  it("returns null for anything else, so only the full string is shown", async () => {
    const { splitLpa } = await import("@/lib/esim-lpa");
    for (const value of ["", "LPA:1$", "LPA:1$host$", "LPA:2$host$code", "not an lpa", "LPA:1$bad host$code"]) {
      expect(splitLpa(value), value).toBeNull();
    }
  });
});

describe("android/ Bubblewrap project (static validation, no SDK needed)", () => {
  const read = (p: string) => readFileSync(path.join(process.cwd(), "android", p), "utf8");
  const twa = JSON.parse(read("twa-manifest.json"));

  it("matches the website's package id, host and app-source start URL", () => {
    expect(twa.packageId).toBe(ANDROID_PACKAGE_NAME);
    expect(twa.host).toBe("esimprove.com");
    expect(twa.startUrl).toBe("/?source=android-app");
    expect(twa.webManifestUrl).toBe("https://esimprove.com/manifest.webmanifest");
    expect(twa.enableNotifications).toBe(false);
    expect(twa.features?.playBilling?.enabled ?? false).toBe(false);
  });

  it("generated Gradle project targets API 36 with the same applicationId", () => {
    const gradle = read("app/build.gradle");
    expect(gradle).toContain('applicationId "com.esimprove.app"');
    expect(gradle).toMatch(/targetSdkVersion 36/);
    expect(gradle).toContain("hostName: 'esimprove.com'");
  });

  it("contains no local URLs, keystores or passwords", async () => {
    const { readdirSync, statSync } = await import("node:fs");
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const full = path.join(dir, name);
        return statSync(full).isDirectory() ? walk(full) : [full];
      });
    const files = walk(path.join(process.cwd(), "android")).filter((f) => !/[\/](build|\.gradle)[\/]/.test(f));
    expect(files.filter((f) => /\.(keystore|jks|apk|aab|idsig)$/i.test(f))).toEqual([]);
    for (const file of files.filter((f) => /\.(json|gradle|xml|properties|java|md)$/.test(f))) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/localhost|127\.0\.0\.1/);
      expect(text, file).not.toMatch(/storePassword|keyPassword\s*=/);
    }
  });
});
