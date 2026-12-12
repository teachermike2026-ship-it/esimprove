/**
 * Chrome checks the Google Play payment method identifier
 * (https://play.google.com/billing) against connect-src before it creates the
 * PaymentRequest. The CSP therefore allows exactly https://play.google.com in
 * connect-src, and nowhere else.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildContentSecurityPolicy, PLAY_BILLING_CONNECT_SRC } from "@/lib/security-headers";

const directive = (csp: string, name: string) =>
  csp.split("; ").find((part) => part.startsWith(`${name} `)) ?? "";

afterEach(() => vi.unstubAllEnvs());

describe("Google Play in the content security policy", () => {
  it("is the exact origin, no wildcard", () => {
    expect(PLAY_BILLING_CONNECT_SRC).toBe("https://play.google.com");
  });

  it("connect-src is the previous list plus https://play.google.com", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
    const csp = buildContentSecurityPolicy({ nonce: "abc" });
    expect(directive(csp, "connect-src")).toBe(
      "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://play.google.com",
    );
  });

  it("is also allowed on the checkout CSP (Whop) and with PostHog configured", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_public");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://eu.i.posthog.com");
    for (const whopElements of [undefined, "production", "sandbox"] as const) {
      const tokens = directive(buildContentSecurityPolicy({ nonce: "abc", whopElements }), "connect-src").split(" ");
      expect(tokens).toContain("https://play.google.com");
      expect(tokens).toContain("https://eu.i.posthog.com");
    }
  });

  it("appears only in connect-src, and no wider Google wildcard is added", () => {
    for (const whopElements of [undefined, "production"] as const) {
      const csp = buildContentSecurityPolicy({ nonce: "abc", whopElements });
      const withPlay = csp.split("; ").filter((part) => part.includes("play.google.com"));
      expect(withPlay.map((part) => part.split(" ")[0])).toEqual(["connect-src"]);
      const tokens = directive(csp, "connect-src").split(" ");
      expect(tokens.filter((token) => token.includes("play.google.com"))).toEqual(["https://play.google.com"]);
      expect(tokens).not.toContain("https://*.google.com");
      expect(tokens).not.toContain("*");
      expect(tokens).not.toContain("https:");
    }
  });

  it("the development CSP keeps it too", () => {
    const tokens = directive(buildContentSecurityPolicy({ nonce: "abc", development: true }), "connect-src").split(" ");
    expect(tokens).toContain("https://play.google.com");
  });
});
