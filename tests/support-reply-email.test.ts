/** Support replies must reach the customer, and Resend must not drop a second, different email. */
import { describe, expect, it } from "vitest";
import { supportReplyEmail } from "@/lib/email-templates";
import { resendIdempotencyKey } from "@/lib/integrations/email/resend";

describe("support reply email", () => {
  const base = { ticketId: "support_1", subject: "Help", reply: "Turn on data roaming.\nThen restart." };

  it("contains the reply itself, so a guest without an account can read it", () => {
    const { text } = supportReplyEmail({ ...base, hasAccount: false });
    expect(text).toContain(base.reply);
    expect(text).not.toContain("/portal/");
    expect(text).not.toMatch(/sign(ing)? in/i);
  });

  it("also links the conversation for customers with an account", () => {
    const { text } = supportReplyEmail({ ...base, hasAccount: true });
    expect(text).toContain(base.reply);
    expect(text).toContain("/portal/support/support_1");
  });
});

describe("Resend idempotency key", () => {
  const message = { to: "a@example.com", subject: "Same subject", template: "support.reply", text: "First reply" };

  it("is the same for a retry of the same email", () => {
    expect(resendIdempotencyKey({ ...message })).toBe(resendIdempotencyKey(message));
  });

  it("differs when the text differs (second reply, second password reset)", () => {
    expect(resendIdempotencyKey({ ...message, text: "Second reply" })).not.toBe(resendIdempotencyKey(message));
  });
});
