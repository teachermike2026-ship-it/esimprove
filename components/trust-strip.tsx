import Link from "next/link";
import { LockIcon } from "@/components/icons";
import { getI18n } from "@/lib/i18n/server";

/** Neutral wordmarks for the accepted payment methods (no third-party artwork is bundled). */
export function PaymentMarks({ label }: { label: string }) {
  const marks = ["VISA", "Mastercard", "Apple Pay", "Google Pay", "USDT"];
  return (
    <ul className="payment-marks" aria-label={label}>
      {marks.map((mark) => (
        <li key={mark} className={`payment-mark payment-mark-${mark.toLowerCase().replace(/\s+/g, "-")}`} lang="en" dir="ltr">
          {mark}
        </li>
      ))}
    </ul>
  );
}

/** Refund summary that matches the published refund policy (lib/legal-content). */
export async function RefundSummary({ className = "" }: { className?: string }) {
  const { t, href } = await getI18n();
  return (
    <p className={`refund-summary small ${className}`.trim()}>
      {t("trust.refund")}{" "}
      <Link href={href("/legal/refunds")}>{t("trust.refundLink")}</Link>
    </p>
  );
}

/** Payment marks, the secure-checkout note and the refund summary, shown next to Buy buttons. */
export async function TrustStrip({ withRefund = true }: { withRefund?: boolean }) {
  const { t } = await getI18n();
  return (
    <div className="trust-strip">
      <PaymentMarks label={t("trust.methodsAria")} />
      <p className="trust-secure small">
        <LockIcon className="inline-icon" /> {t("trust.secure")}
      </p>
      {withRefund ? <RefundSummary /> : null}
    </div>
  );
}
