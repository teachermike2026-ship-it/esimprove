/** Bottom tab bar of the Android app (components/app-tab-bar.tsx). Never shown on the website. */
export type AppTabId = "shop" | "esims" | "help" | "account";

export const APP_TABS = [
  { id: "shop", path: "/", labelKey: "appTabs.shop" },
  { id: "esims", path: "/portal", labelKey: "appTabs.esims" },
  { id: "help", path: "/contact", labelKey: "appTabs.help" },
  { id: "account", path: "/portal/profile", labelKey: "appTabs.account" },
] as const satisfies readonly { id: AppTabId; path: string; labelKey: string }[];

const HELP = ["/contact", "/guides", "/portal/support", "/compatibility", "/legal/faq", "/blog"];
const ACCOUNT = ["/portal/profile", "/login", "/register", "/verify-email", "/delete-account", "/privacy", "/legal", "/about", "/unsubscribe"];
const ESIMS = ["/portal", "/orders", "/checkout/success"];

function under(path: string, bases: readonly string[]): boolean {
  return bases.some((base) => path === base || path.startsWith(`${base}/`));
}

/**
 * The tab to highlight for a page, in any language. The sign-in and sign-up
 * pages highlight the tab that led there (`next`), so "My eSIMs" stays
 * highlighted when a signed-out visitor taps it.
 */
export function activeAppTab(pathname: string | null, next?: string | null): AppTabId {
  const path = (pathname ?? "/").replace(/^\/(?:en|es|fr|ar)(?=\/|$)/, "").replace(/\/+$/, "") || "/";
  if (next?.startsWith("/") && under(path, ["/login", "/register"])) {
    const target = next.split(/[?#]/)[0] ?? "/";
    if (!under(target, ["/login", "/register"])) return activeAppTab(target);
  }
  if (under(path, HELP)) return "help";
  // Receipts open from the Account tab.
  if (under(path, ACCOUNT) || /^\/portal\/orders\/[^/]+\/receipt$/.test(path)) return "account";
  if (under(path, ESIMS)) return "esims";
  return "shop";
}
