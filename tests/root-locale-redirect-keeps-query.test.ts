import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  ANDROID_APP_SOURCE_HEADER,
  hasAndroidAppSource,
  withAndroidAppSource,
} from "@/lib/android-app";

// The Android app (TWA) starts at /?source=android-app and its shortcuts open
// e.g. /portal?source=android-app. Redirects must not drop that flag, or the
// page opens without app mode (cart, Whop and USDT visible).
const BASE = "http://localhost:3000";

function request(path: string, locale?: string, extra: Record<string, string> = {}) {
  const headers = new Headers({ "user-agent": "vitest", ...extra });
  if (locale) headers.set("cookie", `esimprove_locale=${locale}`);
  return new NextRequest(`${BASE}${path}`, { headers });
}

function location(response: Response) {
  const value = response.headers.get("location");
  return value ? new URL(value, BASE) : null;
}

describe("bare root with a saved locale keeps ?source=android-app", () => {
  it.each(["fr", "es", "ar"])("%s: redirects to /%s with the flag", async (locale) => {
    const { proxy } = await import("@/proxy");
    const response = await proxy(request("/?source=android-app", locale));
    expect(response.status).toBe(307);
    const target = location(response)!;
    expect(target.pathname).toBe(`/${locale}`);
    expect(target.searchParams.get("source")).toBe("android-app");
  });

  it("en: serves the root itself, no redirect, so the flag stays in the URL", async () => {
    const { proxy } = await import("@/proxy");
    const response = await proxy(request("/?source=android-app", "en"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.status).toBe(200);
  });

  it("no saved locale: no redirect", async () => {
    const { proxy } = await import("@/proxy");
    const response = await proxy(request("/?source=android-app"));
    expect(response.headers.get("location")).toBeNull();
  });

  it("a plain root visit is still redirected to the saved locale, with no query added", async () => {
    const { proxy } = await import("@/proxy");
    const target = location(await proxy(request("/", "fr")))!;
    expect(target.pathname).toBe("/fr");
    expect(target.search).toBe("");
  });
});

describe("other redirects keep the flag", () => {
  it.each([
    ["/portal?source=android-app", "/login"],
    ["/fr/portal?source=android-app", "/fr/login"],
    ["/ar/portal/esims?source=android-app", "/ar/login"],
  ])("login gate: %s → %s with the flag and the original page in next", async (path, login) => {
    const { proxy } = await import("@/proxy");
    const response = await proxy(request(path));
    expect(response.status).toBe(307);
    const target = location(response)!;
    expect(target.pathname).toBe(login);
    expect(target.searchParams.get("source")).toBe("android-app");
    expect(target.searchParams.get("next")).toContain("source=android-app");
  });

  it("login gate without the flag adds none", async () => {
    const { proxy } = await import("@/proxy");
    const target = location(await proxy(request("/portal")))!;
    expect(target.pathname).toBe("/login");
    expect(target.searchParams.has("source")).toBe(false);
  });

  it("/en/* → unprefixed path keeps the flag", async () => {
    const { proxy } = await import("@/proxy");
    const target = location(await proxy(request("/en/destinations?source=android-app")))!;
    expect(target.pathname).toBe("/destinations");
    expect(target.searchParams.get("source")).toBe("android-app");
  });
});

describe("app-source request header for server-side login redirects", () => {
  it("is set only from the URL; a header sent by the client is removed", async () => {
    const { proxy } = await import("@/proxy");
    const flagged = await proxy(request("/destinations?source=android-app"));
    expect(flagged.headers.get(`x-middleware-request-${ANDROID_APP_SOURCE_HEADER}`)).toBe("1");

    const spoofed = await proxy(request("/destinations", undefined, { [ANDROID_APP_SOURCE_HEADER]: "1" }));
    expect(spoofed.headers.get(`x-middleware-request-${ANDROID_APP_SOURCE_HEADER}`)).toBeNull();
  });

  it("helpers detect the flag and add it to a redirect target only when asked", () => {
    expect(hasAndroidAppSource("?source=android-app")).toBe(true);
    expect(hasAndroidAppSource("?a=1&source=android-app")).toBe(true);
    expect(hasAndroidAppSource("?source=web")).toBe(false);
    expect(hasAndroidAppSource("")).toBe(false);

    expect(withAndroidAppSource("/login?next=%2Fportal", true)).toBe(
      "/login?next=%2Fportal&source=android-app",
    );
    expect(withAndroidAppSource("/fr/login?next=%2Ffr%2Fportal", false)).toBe(
      "/fr/login?next=%2Ffr%2Fportal",
    );
  });
});
