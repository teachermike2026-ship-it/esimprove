import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { PrintButton } from "@/components/app-account-forms";
import { requireUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { payments } from "@/lib/db/schema";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";
import { statusLabel } from "@/lib/i18n/status";
import { LEGAL_BRAND, LEGAL_CONTACT_EMAIL } from "@/lib/legal-profile";
import { formatDateOnly, formatMoney } from "@/lib/money";
import { getOrderByNumber, getOrderItems } from "@/lib/orders";
import { PLAY_PROVIDER } from "@/lib/play-billing/purchases";
import { RECEIPT_PAYMENT_STATUSES } from "@/lib/receipts";
import { listRefundsForOrder } from "@/lib/refunds";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({ path: "/portal/orders", title: t("receipt.title"), robots: { index: false, follow: false } });
}

/** Payment receipt for the customer's own paid order, made from the stored order. */
export default async function ReceiptPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { t, href, htmlLang } = await getI18n();
  const { orderNumber } = await params;
  const user = await requireUser(`/portal/orders/${orderNumber}/receipt`);
  const db = await getDb();
  const order = await getOrderByNumber(db, orderNumber);
  if (!order || order.userId !== user.id || !RECEIPT_PAYMENT_STATUSES.includes(order.paymentStatus)) notFound();
  const [items, refunds, paidWith] = await Promise.all([
    getOrderItems(db, order.id),
    listRefundsForOrder(db, order.id),
    db.select({ provider: payments.provider }).from(payments).where(eq(payments.orderId, order.id)),
  ]);
  const refundedMinor = refunds.filter((refund) => refund.status === "approved").reduce((sum, refund) => sum + refund.amountMinor, 0);
  const googlePlay = paidWith.some((payment) => payment.provider === PLAY_PROVIDER);

  return (
    <div className="es-receipt">
      <h1>{t("receipt.title")}</h1>
      <section className="card form" aria-label={t("receipt.title")}>
        <dl className="meta-list">
          <div>
            <dt>{t("portal.tableOrder")}</dt>
            <dd dir="ltr">{order.orderNumber}</dd>
          </div>
          <div>
            <dt>{t("receipt.paidOn")}</dt>
            <dd>{formatDateOnly(order.paidAt ?? order.createdAt, htmlLang)}</dd>
          </div>
          <div>
            <dt>{t("portal.tableStatus")}</dt>
            <dd>{statusLabel(t, order.paymentStatus)}</dd>
          </div>
          {googlePlay ? (
            <div>
              <dt>{t("receipt.paidWith")}</dt>
              <dd>Google Play</dd>
            </div>
          ) : null}
          <div>
            <dt>{t("receipt.customer")}</dt>
            <dd>
              {order.customerName || user.name}
              <br />
              <span dir="ltr">{order.email || user.email}</span>
            </dd>
          </div>
          <div>
            <dt>{t("receipt.seller")}</dt>
            <dd>
              {LEGAL_BRAND}
              <br />
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} dir="ltr">
                {LEGAL_CONTACT_EMAIL}
              </a>
            </dd>
          </div>
        </dl>
        <ul className="es-receipt-items">
          {items.map((item) => (
            <li key={item.id}>
              <span>
                {item.planName} × {item.quantity}
              </span>
              <span>{formatMoney(item.totalMinor, item.currency)}</span>
            </li>
          ))}
          {order.taxMinor > 0 ? (
            <li>
              <span>{t("receipt.tax")}</span>
              <span>{formatMoney(order.taxMinor, order.currency)}</span>
            </li>
          ) : null}
          <li className="es-receipt-total">
            <span>{t("receipt.total")}</span>
            <span>{formatMoney(order.totalMinor, order.currency)}</span>
          </li>
          {refundedMinor > 0 ? (
            <li>
              <span>{t("receipt.refunded")}</span>
              <span>−{formatMoney(refundedMinor, order.currency)}</span>
            </li>
          ) : null}
        </ul>
        <p className="es-app-note">{t(googlePlay ? "receipt.notePlay" : "receipt.note")}</p>
      </section>
      <div className="hero-actions section-tight es-no-print">
        <PrintButton label={t("receipt.print")} />
        <Link className="button button-ghost" href={href(`/portal/orders/${order.orderNumber}`)}>
          {t("receipt.openOrder")}
        </Link>
      </div>
    </div>
  );
}
