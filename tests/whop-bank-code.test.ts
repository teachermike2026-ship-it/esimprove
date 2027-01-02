/**
 * 3D Secure (the bank's own code or app approval) on every Whop card checkout.
 * `@whop/sdk` is an in-memory stub: no request can reach Whop, and the key and
 * IDs are placeholders.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bodies: Array<{ variant?: Record<string, unknown> }> = [];
let confirmedLevel: string | null = "mandate_challenge";

vi.mock("@whop/sdk", () => {
  class WhopClient {
    checkoutConfigurations = {
      create: async (body: { variant?: Record<string, unknown> }) => {
        bodies.push(body);
        return {
          id: "ch_synthetic01",
          purchase_url: "https://whop.com/checkout/ch_synthetic01",
          effective_payment_method_configuration: { enabled: ["card"], disabled: [], include_platform_defaults: true },
          variant: {
            id: "plan_inline01",
            initial_price: 2.71,
            currency: "usd",
            billing_type: "one_time",
            three_ds_level: confirmedLevel,
          },
        };
      },
    };
  }
  return {
    WhopClient,
    WhopEnvironment: { Production: "https://production.invalid", Sandbox: "https://sandbox.invalid" },
  };
});

import { createWhopCheckout } from "@/lib/integrations/payment/whop";

const input = {
  orderId: "order_synthetic01",
  orderNumber: "ESP-0001",
  paymentId: "pay_synthetic01",
  amountMinor: 271,
  currency: "USD",
  customerEmail: "traveler@example.com",
  returnUrl: "https://esimprove.example/checkout/success?order=ESP-0001",
  taxMinor: 0,
  items: [
    { planId: "plan_local_1", planSlug: "esim-id-1-7", planName: "Indonesia 1GB 7Days", quantity: 1, unitPriceMinor: 271 },
  ],
};

describe("bank code on card payments", () => {
  beforeEach(() => {
    bodies.length = 0;
    confirmedLevel = "mandate_challenge";
    vi.stubEnv("WHOP_COMPANY_API_KEY", "apik_synthetic_not_real");
    vi.stubEnv("WHOP_SANDBOX", "true");
    vi.stubEnv("WHOP_PRODUCT_ID", "prod_synthetic01");
    vi.stubEnv("WHOP_ACCOUNT_ID", "biz_synthetic01");
    vi.stubEnv("WHOP_PLAN_VARIANT_MAP", "{}");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("asks Whop for a 3D Secure challenge, and says nothing when Whop confirms it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await createWhopCheckout(input);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]!.variant).toMatchObject({ three_ds_level: "mandate_challenge", initial_price: 2.71 });
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([null, "frictionless_if_required"])("keeps selling but logs it when Whop answers %s", async (level) => {
    confirmedLevel = level;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const session = await createWhopCheckout(input);
    expect(session.checkoutUrl).toBe("https://whop.com/checkout/ch_synthetic01");
    expect(warn).toHaveBeenCalledWith("Whop checkout created without a confirmed 3D Secure challenge");
  });
});
