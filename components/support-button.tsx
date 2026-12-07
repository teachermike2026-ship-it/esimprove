import Link from "next/link";
import { HeadsetIcon } from "@/components/icons";
import { whatsappNumber } from "@/lib/config";
import { getI18n } from "@/lib/i18n/server";

/**
 * Floating support button on every storefront page. Opens WhatsApp when
 * a number is configured (the built-in support line by default); otherwise it links to the Contact page.
 */
export async function SupportButton() {
  const { t, href } = await getI18n();
  const number = whatsappNumber();
  if (number) {
    const text = encodeURIComponent(t("contact.whatsappPrefill"));
    return (
      <a
        className="support-fab"
        href={`https://wa.me/${number}?text=${text}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t("support.buttonAria")}
        data-analytics-whatsapp
      >
        <HeadsetIcon aria-hidden="true" />
        <span>{t("support.whatsapp")}</span>
      </a>
    );
  }
  return (
    <Link className="support-fab" href={href("/contact")} aria-label={t("support.buttonAria")}>
      <HeadsetIcon aria-hidden="true" />
      <span>{t("support.button")}</span>
    </Link>
  );
}
