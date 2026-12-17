import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics-tracker";
import { ThemeToggle } from "@/components/theme-toggle";
import { logoutAction } from "@/lib/auth/actions";
import { localeList, localizedHref } from "@/lib/i18n/config";
import { getI18n } from "@/lib/i18n/server";

const LINKS = [
  { href: "/orders", labelKey: "appHub.findOrder" },
  { href: "/about", labelKey: "footer.about" },
  { href: "/legal/terms", labelKey: "footer.terms" },
  { href: "/legal/privacy", labelKey: "footer.privacy" },
  { href: "/legal/refunds", labelKey: "footer.refunds" },
  { href: "/legal/esim-service", labelKey: "footer.esimService" },
  { href: "/legal/cookies", labelKey: "footer.cookies" },
  { href: "/legal/notice", labelKey: "footer.notice" },
  { href: "/legal/accessibility", labelKey: "footer.accessibility" },
  { href: "/privacy/request", labelKey: "footer.privacyRequest" },
  { href: "/delete-account", labelKey: "profile.deleteTitle" },
] as const;

/**
 * Android app only (Account tab and sign-in page): what the website keeps in
 * its header and footer, which the app hides. Language links are plain anchors
 * for a full page load, like components/language-switcher.tsx.
 */
export async function AppAccountMenu({ signedIn }: { signedIn: boolean }) {
  const { t, href, locale, pathname } = await getI18n();
  const path = pathname || "/";
  return (
    <section className="es-app-menu" aria-labelledby="app-menu-title" data-app-only="block" hidden>
      <h2 id="app-menu-title">{t("appTabs.menuTitle")}</h2>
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
        <span>{t("appTabs.theme")}</span>
        <ThemeToggle toDarkLabel={t("theme.toDark")} toLightLabel={t("theme.toLight")} />
      </div>
      <ul className="es-app-menu-list">
        {LINKS.map((link) => (
          <li key={link.href}>
            <Link href={href(link.href)}>{t(link.labelKey)}</Link>
          </li>
        ))}
        <li>
          <CookieSettingsButton className="es-app-menu-button" />
        </li>
        {signedIn ? (
          <li>
            <form action={logoutAction}>
              <button className="es-app-menu-button" type="submit">
                {t("nav.signOut")}
              </button>
            </form>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
