/**
 * The Android app home shows Google Play prices in "Popular destinations"
 * (Digital Goods API `getDetails()`), which Chrome refuses under
 * `Permissions-Policy: payment=()`. The four home pages therefore get the
 * same `payment=(self)` policy as the plan pages: our own origin only, every
 * other feature still off, and every other page unchanged.
 */
import { describe, expect, it } from "vitest";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import nextConfig from "../next.config";
import {
  APP_HOME_PAGE_SOURCES,
  CHECKOUT_PAYMENT_PERMISSIONS_POLICY,
  PLAY_CHECKOUT_PERMISSIONS_POLICY,
} from "@/lib/security-headers";

const SITE_POLICY = "camera=(), microphone=(), geolocation=(), payment=()";

/** Like Next: every matching rule applies and the last one wins. */
async function policyForPath(pathname: string): Promise<string | undefined> {
  const rules = await nextConfig.headers!();
  let value: string | undefined;
  for (const rule of rules) {
    if (!getPathMatch(rule.source, { strict: true, removeUnnamedParams: true })(pathname)) continue;
    for (const header of rule.headers) if (header.key === "Permissions-Policy") value = header.value;
  }
  return value;
}

describe("app home: Google Play prices allowed by Permissions-Policy", () => {
  it("lists exactly the home page in the four languages", () => {
    expect([...APP_HOME_PAGE_SOURCES]).toEqual(["/", "/:locale(fr|es|ar)"]);
  });

  it.each(["/", "/fr", "/es", "/ar"])("%s gets payment=(self), our origin only", async (pathname) => {
    const policy = await policyForPath(pathname);
    expect(policy).toBe(PLAY_CHECKOUT_PERMISSIONS_POLICY);
    expect(policy).toContain("camera=()");
    expect(policy).toContain("microphone=()");
    expect(policy).toContain("geolocation=()");
    expect(policy).not.toMatch(/https?:|\*/);
  });

  it.each([
    "/de",
    "/en",
    "/fr/destinations",
    "/destinations",
    "/destinations/france",
    "/ar/destinations/france",
    "/plans",
    "/blog",
    "/login",
    "/portal",
    "/checkout/success",
    "/api/play-billing/verify",
  ])("%s keeps payment=()", async (pathname) => {
    expect(await policyForPath(pathname)).toBe(SITE_POLICY);
  });

  it("leaves the checkout funnel policy and the rule order unchanged", async () => {
    expect(await policyForPath("/checkout")).toBe(CHECKOUT_PAYMENT_PERMISSIONS_POLICY);
    expect(await policyForPath("/ar/checkout/pay/order_123")).toBe(CHECKOUT_PAYMENT_PERMISSIONS_POLICY);
    const sources = (await nextConfig.headers!()).map((rule) => rule.source);
    expect(sources[0]).toBe("/(.*)");
    expect(sources.indexOf("/")).toBeGreaterThan(sources.indexOf("/:locale(fr|es|ar)/cart"));
    expect(sources.indexOf("/:locale(fr|es|ar)")).toBeLessThan(sources.indexOf("/checkout"));
    expect(sources.slice(-4)).toEqual([
      "/checkout",
      "/:locale(fr|es|ar)/checkout",
      "/checkout/pay/:path*",
      "/:locale(fr|es|ar)/checkout/pay/:path*",
    ]);
  });
});
