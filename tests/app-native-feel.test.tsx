/**
 * Android app: fast first load, smooth movement, no cookie banner and
 * sign-in screens that look like an app. The website keeps its own look.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { heroFrame } from "@/components/app-shop/app-plan-page";
import { panelClip } from "@/components/app-shop/app-search-panel";
import { appStoreUrl, isAppStoreRequest, pageAllowsPlayPrices } from "@/lib/app-store-link";
import { CONSENT_SET_ATTRIBUTE, consentBootScript } from "@/lib/consent-boot";
import { FLAG_CODES, smallFlagSrc } from "@/lib/flags";
import { clientDictionary, isClientText } from "@/lib/i18n/client-dictionary";
import { appCookieConsentVariants } from "@/lib/legal-content/app-variants";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { locales } from "@/lib/i18n/config";

const root = process.cwd();
const source = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");

/** Every file the browser gets: "use client" files and what they import. */
function clientFiles(): string[] {
  const all: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.tsx?$/.test(entry.name)) all.push(file);
    }
  };
  ["app", "components", "lib"].forEach((dir) => walk(path.join(root, dir)));
  const resolve = (from: string, spec: string) => {
    const base = spec.startsWith("@/") ? path.join(root, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
    if (!base) return null;
    return ["", ".tsx", ".ts", "/index.ts", "/index.tsx"].map((end) => base + end).find((file) => existsSync(file) && statSync(file).isFile()) ?? null;
  };
  const queue = all.filter((file) => /^\s*(\/\*[\s\S]*?\*\/\s*)?["']use client["']/.test(source(file)));
  const seen = new Set(queue);
  while (queue.length > 0) {
    const file = queue.pop()!;
    for (const match of source(file).matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) {
      const next = resolve(file, match[1]);
      if (!next || seen.has(next) || /i18n[\\/]dictionaries/.test(next) || /^\s*["']use server["']/.test(source(next))) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return [...seen];
}

describe("pages are lighter", () => {
  it("sends the browser every text its code uses, and much less than all texts", () => {
    const keys = Object.keys(dictionaries.en);
    const known = new Set(keys);
    const missing = new Set<string>();
    for (const file of clientFiles()) {
      if (file.endsWith("client-dictionary.ts")) continue;
      const text = source(file);
      for (const match of text.matchAll(/["'`]([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_-]+)+)["'`]/g)) {
        if (known.has(match[1]) && !isClientText(match[1])) missing.add(`${match[1]} (${path.relative(root, file)})`);
      }
      // Texts with a changing end, like t(`region.${slug}`).
      for (const match of text.matchAll(/`([a-z][A-Za-z0-9]*\.[A-Za-z0-9_.-]*)\$\{/g)) {
        for (const key of keys) if (key.startsWith(match[1]) && !isClientText(key)) missing.add(`${key} (${path.relative(root, file)})`);
      }
    }
    expect([...missing]).toEqual([]);
    for (const locale of locales) {
      const all = JSON.stringify(dictionaries[locale]).length;
      expect(JSON.stringify(clientDictionary(dictionaries[locale])).length).toBeLessThan(all * 0.65);
    }
  });

  it("loads the error reporter after the page, not before it", () => {
    const file = source("instrumentation-client.ts");
    expect(file).not.toMatch(/^import (?!type)[^\n]*@sentry/m);
    expect(file).toMatch(/import\(/);
  });

  it("opens the Store without the website home page behind it", () => {
    expect(appStoreUrl("/")).toBe("/?source=android-app");
    expect(appStoreUrl("/ar?x=1#plans")).toBe("/ar?x=1&source=android-app#plans");
    expect(isAppStoreRequest("android-app")).toBe(true);
    expect(isAppStoreRequest(undefined)).toBe(false);
    expect(isAppStoreRequest(["android-app"])).toBe(false);
    expect(source("app/page.tsx")).toContain("<WebsiteHome />");
  });

  it("opens the Store in place only where Google Play prices are allowed", () => {
    expect(pageAllowsPlayPrices({ permissionsPolicy: { allowsFeature: () => true } })).toBe(true);
    expect(pageAllowsPlayPrices({ featurePolicy: { allowsFeature: () => false } })).toBe(false);
    expect(pageAllowsPlayPrices({})).toBe(false);
    expect(pageAllowsPlayPrices(null)).toBe(false);
  });
});

describe("movement is smooth", () => {
  it("moves with transform and clip only, never by laying out the page again", () => {
    for (const file of ["components/app-shop/app-plan-page.tsx", "components/app-shop/app-search-panel.tsx"]) {
      expect(source(file), file).not.toMatch(/\{ top: `/);
    }
    for (const file of ["app/android-app-native.css", "app/android-app-ui.css", "app/android-app-shop.css"]) {
      for (const frames of source(file).matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)) {
        expect(frames[1], file).not.toMatch(/^\s*(top|left|width|height|margin[\w-]*|padding[\w-]*):/m);
      }
    }
  });

  it("keeps live blur away from moving cards", () => {
    expect(source("app/android-app-shop.css")).not.toMatch(/backdrop-filter:\s*blur/);
  });

  it("has a small picture of every flag for the lists", () => {
    for (const code of FLAG_CODES) expect(existsSync(`public${smallFlagSrc(code)}`), code).toBe(true);
  });

  it("puts the big picture exactly over the card it came from", () => {
    const frame = heroFrame({ top: 100, left: 40, width: 200, height: 300 }, { width: 400, height: 400 }, 30);
    // Scale 0.75 covers 300x300: 50px too wide on both sides, cut by the clip.
    expect(frame.transform).toBe("translate(-10.00px, 100.00px) scale(0.75000)");
    expect(frame.clipPath).toBe("inset(0.00px 66.67px round 40.00px)");
  });

  it("uncovers the search panel from the place of the search bar", () => {
    expect(panelClip({ top: 10, left: 10, width: 300, height: 500 }, { top: 60, left: 20, width: 280, height: 58 })).toBe(
      "inset(50.0px 10.0px 392.0px 10.0px round 29px)",
    );
  });
});

describe("cookie banner", () => {
  const VERSION = "v-test";
  const run = (stored: string | null) => {
    const attributes = new Map<string, string>();
    vm.runInNewContext(consentBootScript(VERSION), {
      localStorage: { getItem: () => stored },
      document: { documentElement: { setAttribute: (name: string, value: string) => attributes.set(name, value) } },
      JSON,
      Date,
    });
    return attributes.has(CONSENT_SET_ATTRIBUTE);
  };
  const choice = (over: object = {}) =>
    JSON.stringify({ version: VERSION, timestamp: new Date().toISOString(), categories: { necessary: true }, action: "reject", ...over });

  it("is asked once: a stored choice hides it before the first paint", () => {
    expect(run(choice())).toBe(true);
  });

  it("is asked again without a choice, for a new version, or after 180 days", () => {
    expect(run(null)).toBe(false);
    expect(run("not json")).toBe(false);
    expect(run(choice({ version: "older" }))).toBe(false);
    expect(run(choice({ timestamp: new Date(Date.now() - 181 * 86_400_000).toISOString() }))).toBe(false);
    expect(run(choice({ timestamp: "never" }))).toBe(false);
  });

  it("never shows the cookie banner in the app, and keeps Cookie settings there", () => {
    const css = source("app/android-app-native.css");
    expect(css).toMatch(/html\[data-android-app="1"\] \.consent-banner \{\n {2}display: none;/);
    for (const file of ["app/android-app-ui.css", "app/android-app-tabs.css", "app/android-app-shop.css"]) {
      expect(source(file), file).not.toMatch(/consent-banner[^{]*\{[^}]*display:/);
    }
    // No banner is no consent: without a stored yes nothing optional may run.
    expect(source("components/app-account-menu.tsx")).toContain("<CookieSettingsButton");
    expect(source("components/analytics-tracker.tsx")).toContain('{t("consent.reject")}');
    for (const locale of locales) expect(appCookieConsentVariants(locale)["consent:0"]).toBeTruthy();
  });
});

describe("native sign-in screens", () => {
  it("gives every account step the app's top bar", () => {
    for (const [file, name] of [
      ["app/login/page.tsx", "login"],
      ["app/register/page.tsx", "register"],
      ["app/login/forgot/page.tsx", "step"],
      ["app/login/reset/page.tsx", "step"],
      ["app/login/2fa/page.tsx", "step"],
      ["app/verify-email/page.tsx", "step"],
    ]) {
      expect(source(file), file).toContain(`data-app-auth="${name}"`);
      expect(source(file), file).toContain("<AppAuthBar />");
    }
  });

  it("never shows the app's parts on the website", () => {
    const bar = source("components/app-auth-bar.tsx");
    expect(bar.match(/data-app-only="block"/g)).toHaveLength(2);
    const login = source("app/login/page.tsx");
    for (const name of ["es-auth-actions", "es-auth-more"]) expect(login).toContain(`className="${name}" data-app-only="block" hidden`);
  });

  it("keeps all app styles inside the app", () => {
    const css = source("app/android-app-native.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@keyframes [\w-]+ \{[\s\S]*?\n\}/g, "");
    for (const match of css.matchAll(/([^{}]+)\{/g)) {
      const selector = match[1].trim();
      if (selector.startsWith("@") || selector === `html[${CONSENT_SET_ATTRIBUTE}] .consent-banner`) continue;
      // es-auth-* parts exist only in elements that are hidden on the website.
      expect(selector).toMatch(/^(html\[data-android-app="1"\]|(\[dir="rtl"\] )?\.es-auth-)/);
    }
  });
});
