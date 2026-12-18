import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics-tracker";
import { PlanAlertSwitches } from "@/components/app-account-forms";
import { ThemeToggle } from "@/components/theme-toggle";
import { ANDROID_APP_VERSION, ANDROID_PACKAGE_NAME, androidPurchaseMode } from "@/lib/android-app";
import { logoutAction } from "@/lib/auth/actions";
import type { SessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { localeList, localizedHref } from "@/lib/i18n/config";
import { getI18n } from "@/lib/i18n/server";
import { formatDateOnly, formatMoney } from "@/lib/money";
import { listOrdersForUser } from "@/lib/orders";
import { getPlanAlertChoices } from "@/lib/plan-alerts";
import { RECEIPT_PAYMENT_STATUSES } from "@/lib/receipts";

const ORDERS_SHOWN = 5;

/** Help: what the app's former Help tab opened (contact) and where it led. */
const HELP_LINKS = [
  { href: "/contact", labelKey: "appAccount.contact" },
  { href: "/guides", labelKey: "appAccount.guides" },
  { href: "/compatibility", labelKey: "appAccount.compatibility" },
  { href: "/legal/faq", labelKey: "appAccount.faq" },
  { href: "/legal/refunds", labelKey: "deleteAccount.refundLink" },
  { href: "/legal/privacy", labelKey: "footer.privacy" },
  { href: "/legal/terms", labelKey: "footer.terms" },
] as const;

const MORE_LINKS = [
  { href: "/about", labelKey: "footer.about" },
  { href: "/legal/esim-service", labelKey: "footer.esimService" },
  { href: "/legal/cookies", labelKey: "footer.cookies" },
  { href: "/legal/notice", labelKey: "footer.notice" },
  { href: "/legal/accessibility", labelKey: "footer.accessibility" },
  { href: "/privacy/request", labelKey: "footer.privacyRequest" },
] as const;

/**
 * Android app only: the Account tab, and the same settings under the sign-in
 * form for visitors who are signed out. It also holds what the website keeps
 * in its header and footer, which the app hides. Language links are plain
 * anchors for a full page load, like components/language-switcher.tsx.
 */
export async function AppAccountMenu({ user }: { user: SessionUser | null }) {
  const { t, href, locale, htmlLang, pathname } = await getI18n();
  const path = pathname || "/";
  const db = user ? await getDb() : null;
  const orders =
    db && user
      ? (await listOrdersForUser(db, user.id)).filter((order) => RECEIPT_PAYMENT_STATUSES.includes(order.paymentStatus))
      : [];
  const alerts = db && user ? await getPlanAlertChoices(db, user.id) : null;

  return (
    <div className="es-app-menu" data-app-only="block" hidden>
      {user ? (
        <>
          <section className="es-app-card es-app-profile" aria-labelledby="app-profile-name">
            <span className="es-app-avatar" aria-hidden="true">
              {(user.name || user.email).trim().charAt(0).toUpperCase()}
            </span>
            <div className="es-app-profile-text">
              <h1 id="app-profile-name">{user.name}</h1>
              <p dir="ltr">{user.email}</p>
              <Link href={href("/portal/profile/edit")}>{t("appAccount.editProfile")}</Link>
            </div>
          </section>

          <section className="es-app-card" aria-labelledby="app-orders-title">
            <h2 id="app-orders-title">{t("appAccount.orders")}</h2>
            {orders.length === 0 ? (
              <p className="es-app-note">{t("appAccount.noOrders")}</p>
            ) : (
              <ul className="es-app-menu-list">
                {orders.slice(0, ORDERS_SHOWN).map((order) => (
                  <li key={order.id} className="es-app-order">
                    <Link href={href(`/portal/orders/${order.orderNumber}`)}>
                      <strong dir="ltr">{order.orderNumber}</strong>
                      <small>
                        {formatDateOnly(order.paidAt ?? order.createdAt, htmlLang)} · {formatMoney(order.totalMinor, order.currency)}
                      </small>
                    </Link>
                    <Link className="es-app-receipt-link" href={href(`/portal/orders/${order.orderNumber}/receipt`)}>
                      {t("receipt.title")}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {orders.length > ORDERS_SHOWN ? (
              <Link className="es-app-more" href={href("/portal")}>
                {t("appAccount.allOrders")}
              </Link>
            ) : null}
          </section>

          <section className="es-app-card" aria-labelledby="app-payment-title">
            <h2 id="app-payment-title">{t("appAccount.payment")}</h2>
            {/* Google Play rules: the app names no other way to pay. */}
            {androidPurchaseMode() === "play_billing" ? <p className="es-app-strong">Google Play</p> : null}
            <p className="es-app-note">
              {t(androidPurchaseMode() === "play_billing" ? "appAccount.paymentPlay" : "appAccount.paymentNone")}
            </p>
          </section>
        </>
      ) : null}

      <section className="es-app-card" aria-labelledby="app-menu-title">
        <h2 id="app-menu-title">{t("appAccount.language")}</h2>
        <div className="es-app-menu-languages" role="group" aria-label={t("languageSwitcher.available")}>
          {localeList.map(({ code, nativeName }) => (
            <a
              key={code}
              href={code === "en" ? `/en${path === "/" ? "" : path}` : localizedHref(path, code)}
              lang={code}
              hrefLang={code}
              data-keep-app-mode=""
              aria-current={code === locale ? "true" : undefined}
            >
              {nativeName}
            </a>
          ))}
        </div>
        <div className="es-app-menu-row">
          <span>{t("appAccount.currency")}</span>
          <span dir="ltr">USD ($)</span>
        </div>
        <div className="es-app-menu-row">
          <span>{t("appTabs.theme")}</span>
          <ThemeToggle toDarkLabel={t("theme.toDark")} toLightLabel={t("theme.toLight")} />
        </div>
      </section>

      {alerts && user ? (
        <section className="es-app-card" aria-labelledby="app-alerts-title">
          <h2 id="app-alerts-title">{t("appAccount.notifications")}</h2>
          <PlanAlertSwitches choices={alerts} />
          <p className="es-app-note">{t("appAccount.notificationsNote", { email: user.email })}</p>
        </section>
      ) : null}

      <section className="es-app-card" aria-labelledby="app-help-title">
        <h2 id="app-help-title">{t("appTabs.help")}</h2>
        <ul className="es-app-menu-list">
          {HELP_LINKS.map((link) => (
            <li key={link.href}>
              <Link href={href(link.href)}>{t(link.labelKey)}</Link>
            </li>
          ))}
          {user ? (
            <li>
              <Link href={href("/portal/support")}>{t("appAccount.support")}</Link>
            </li>
          ) : (
            <li>
              <Link href={href("/orders")}>{t("appHub.findOrder")}</Link>
            </li>
          )}
          <li>
            <details>
              <summary>{t("appAccount.more")}</summary>
              <ul className="es-app-menu-list">
                {MORE_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link href={href(link.href)}>{t(link.labelKey)}</Link>
                  </li>
                ))}
                <li>
                  <CookieSettingsButton className="es-app-menu-button" />
                </li>
              </ul>
            </details>
          </li>
        </ul>
      </section>

      <section className="es-app-card">
        <ul className="es-app-menu-list">
          <li>
            <a href={`https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_NAME}`} target="_blank" rel="noopener noreferrer">
              {t("appAccount.rate")}
            </a>
          </li>
          {user ? (
            <li>
              <form action={logoutAction}>
                <button className="es-app-menu-button" type="submit">
                  {t("nav.signOut")}
                </button>
              </form>
            </li>
          ) : null}
          <li>
            <Link className="es-app-danger" href={href(user ? "/portal/profile/delete" : "/delete-account")}>
              {t("profile.deleteTitle")}
            </Link>
          </li>
        </ul>
      </section>

      <p className="es-app-version">{t("appAccount.version", { version: ANDROID_APP_VERSION })}</p>
    </div>
  );
}
