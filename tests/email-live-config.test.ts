/** Live email settings: which sender is accepted and where replies go. No email is sent. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { liveEmailProblems } from "@/lib/config";
import { resendConfigFromEnv, senderAddress } from "@/lib/integrations/email/resend";

// Made-up key in the right format; never a real one.
const env = { EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_test", EMAIL_FROM: "ESIMPROVE <contact@esimprove.com>", EMAIL_REPLY_TO: "" };
const use = (patch: Partial<typeof env> = {}) => {
  const all = { ...env, ...patch };
  for (const [name, value] of Object.entries(all)) vi.stubEnv(name, value);
  return all as unknown as NodeJS.ProcessEnv;
};

describe("live email settings", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("accepts a sender on the own domain; replies go to it unless set", () => {
    expect(liveEmailProblems(use())).toEqual([]);
    expect(resendConfigFromEnv()?.replyTo).toBe("contact@esimprove.com");
    use({ EMAIL_REPLY_TO: "help@esimprove.com" });
    expect(resendConfigFromEnv()?.replyTo).toBe("help@esimprove.com");
  });

  it("refuses Resend's test sender, which cannot reach customers", () => {
    expect(liveEmailProblems(use({ EMAIL_FROM: "Test <onboarding@resend.dev>" }))).toHaveLength(1);
    expect(resendConfigFromEnv()).toBeNull();
  });

  it("names every missing setting", () => {
    expect(liveEmailProblems(use({ EMAIL_PROVIDER: "", RESEND_API_KEY: "", EMAIL_FROM: "" }))).toHaveLength(3);
  });

  it("reads the address from a sender with or without a name", () => {
    expect(senderAddress("ESIMPROVE <Contact@esimprove.com>")).toBe("contact@esimprove.com");
    expect(senderAddress("contact@esimprove.com")).toBe("contact@esimprove.com");
    expect(senderAddress("no address")).toBeNull();
  });
});
