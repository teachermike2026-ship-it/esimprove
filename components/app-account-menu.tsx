import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics-tracker";
import { AppCount } from "@/components/app-count";
import { AppPlayCurrency } from "@/components/app-play-currency";
import { PlanAlertSwitches } from "@/components/app-account-forms";
import { ThemeToggle } from "@/components/theme-toggle";
import { appStats } from "@/lib/app-my-esims";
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

/** The website footer's links, in short groups (the app hides the footer). */
const HELP_LINKS = [
  {
    titleKey: "appStore.groupMore",
    links: [
      { href: "/about", labelKey: "footer.about" },
      { href: "/about#how-it-works", labelKey: "footer.howItWorks" },
      { href: "/compatibility", labelKey: "footer.deviceCompatibility" },
      { href: "/legal/faq", labelKey: "footer.faq" },
    ],
  },
  {
    titleKey: "appStore.groupHelp",
    links: [
      { href: "/contact", labelKey: "footer.contactSupport" },
      { href: "/guides", labelKey: "footer.installationGuide" },
      { href: "/legal/refunds", labelKey: "footer.refunds" },
      { href: "/legal/esim-service", labelKey: "footer.esimService" },
    ],
  },
  {
    titleKey: "appStore.groupLegal",
    links: [
      { href: "/legal/terms", labelKey: "footer.terms" },
      { href: "/legal/privacy", labelKey: "footer.privacy" },
      { href: "/legal/cookies", labelKey: "footer.cookies" },
      { href: "/legal/notice", labelKey: "footer.notice" },
      { href: "/legal/accessibility", labelKey: "footer.accessibility" },
      { href: "/privacy/request", labelKey: "footer.privacyRequest" },
    ],
  },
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
  const stats = db && user ? await appStats(db, user.id) : null;

  return (
    <div className="es-app-menu" data-app-only="block" hidden>
      {user ? (
        <>
          <section className="es-app-hero" aria-labelledby="app-profile-name">
            <div className="es-app-hero-photo" aria-hidden="true">
              <svg viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="46" />
              </svg>
              <span className="es-app-avatar-big">{(user.name || user.email).trim().charAt(0).toUpperCase()}</span>
            </div>
            <h1 id="app-profile-name">{user.name}</h1>
            <p dir="ltr">{user.email}</p>
            <Link href={href("/portal/profile/edit")}>{t("appAccount.editProfile")}</Link>
          </section>

          {stats ? (
            <div className="es-app-stats">
              <div className="es-app-stat">
                <AppCount value={stats.esims} />
                {t("appStore.statEsims")}
              </div>
              <div className="es-app-stat">
                <AppCount value={stats.countries} />
                {t("appStore.statCountries")}
              </div>
              <div className="es-app-stat">
                <AppCount value={stats.gigabytes} />
                {t("appStore.statData")}
              </div>
            </div>
          ) : null}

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
          {/* Google Play shows and charges its own local currency, not the website's dollars. */}
          {androidPurchaseMode() === "play_billing" ? (
            <AppPlayCurrency unknown={t("appAccount.currencyPlay")} locale={locale} />
          ) : (
            <span dir="ltr">USD ($)</span>
          )}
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

      {HELP_LINKS.map((group, index) => (
        <section key={group.titleKey} className="es-app-card" aria-labelledby={`app-links-${index}`}>
          <h2 id={`app-links-${index}`}>{t(group.titleKey)}</h2>
          <ul className="es-app-menu-list">
            {group.links.map((link) => (
              <li key={link.labelKey}>
                <Link href={href(link.href)}>{t(link.labelKey)}</Link>
              </li>
            ))}
            {group.titleKey === "appStore.groupHelp" && user ? (
              <li>
                <Link href={href("/portal/support")}>{t("appAccount.support")}</Link>
              </li>
            ) : null}
            {group.titleKey === "appStore.groupLegal" ? (
              <li>
                <CookieSettingsButton className="es-app-menu-button" />
              </li>
            ) : null}
          </ul>
        </section>
      ))}

      <section className="es-app-card" aria-labelledby="app-account-links">
        <h2 id="app-account-links">{t("appStore.groupAccount")}</h2>
        <ul className="es-app-menu-list">
          {user ? (
            <li>
              <Link href={href("/portal")}>{t("footer.myOrders")}</Link>
            </li>
          ) : (
            // Signed out, this menu sits under the sign-in form: no second link to it.
            <li>
              <Link href={href("/orders")}>{t("appHub.findOrder")}</Link>
            </li>
          )}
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
