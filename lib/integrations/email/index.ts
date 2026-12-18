import { flags, mockCommerceAllowed } from "@/lib/config";
import { MockEmailTransport } from "@/lib/integrations/email/mock";
import {
  DisabledLiveEmailTransport,
  DisabledUnconfiguredEmailTransport,
} from "@/lib/integrations/email/disabled";
import type { EmailTransport } from "@/lib/integrations/email/types";
import { ResendEmailTransport, resendConfigFromEnv } from "@/lib/integrations/email/resend";

let transport: EmailTransport | undefined;
let configurationWarningLogged = false;

function warnConfigurationOnce(message: string): void {
  if (configurationWarningLogged) return;
  configurationWarningLogged = true;
  console.error(`[email] ${message}`);
}

/** Tests only: replace the email transport (null restores normal selection). */
export function setEmailTransportOverride(next: EmailTransport | null): void {
  transport = next ?? undefined;
}

export function getEmailTransport(): EmailTransport {
  if (!transport) {
    if (flags.emailLive) {
      // Real email only with an explicit EMAIL_PROVIDER=resend and a complete
      // configuration; otherwise sending stays blocked (and never blocks eSIM
      // delivery, which happens on the website).
      const resend = (process.env.EMAIL_PROVIDER ?? "").trim().toLowerCase() === "resend" ? resendConfigFromEnv() : null;
      if (resend) {
        transport = new ResendEmailTransport(resend);
      } else {
        warnConfigurationOnce(
          "EMAIL_LIVE_ENABLED is on but Resend is not fully configured. Set EMAIL_PROVIDER=resend, a RESEND_API_KEY starting with re_, and EMAIL_FROM on a verified domain (for example hello@esimprove.com); onboarding@resend.dev cannot deliver to customers.",
        );
        transport = new DisabledLiveEmailTransport();
      }
    } else if (!mockCommerceAllowed) {
      warnConfigurationOnce(
        "live email is disabled in this deployment (EMAIL_LIVE_ENABLED is not true), so customer emails are recorded as failed. Set EMAIL_LIVE_ENABLED=true, EMAIL_PROVIDER=resend, RESEND_API_KEY, EMAIL_FROM and EMAIL_REPLY_TO in Netlify.",
      );
      transport = new DisabledUnconfiguredEmailTransport();
    } else {
      transport = new MockEmailTransport();
    }
  }
  return transport;
}
