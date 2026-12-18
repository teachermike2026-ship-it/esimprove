/** Bottom tab bar of the Android app (components/app-tab-bar.tsx). Never shown on the website. */
/** Store, My eSIMs and Profile. Help lives in the Profile tab (components/app-account-menu.tsx). */
export type AppTabId = "shop" | "esims" | "account";

export const APP_TABS = [
  { id: "shop", path: "/", labelKey: "appTabs.shop" },
  { id: "esims", path: "/my-esims", labelKey: "appTabs.esims" },
  { id: "account", path: "/portal/profile", labelKey: "appTabs.account" },
] as const satisfies readonly { id: AppTabId; path: string; labelKey: string }[];

const ACCOUNT = ["/contact", "/guides", "/portal/support", "/compatibility", "/blog", "/portal/profile", "/login", "/register", "/verify-email", "/delete-account", "/privacy", "/legal", "/about", "/unsubscribe"];
const ESIMS = ["/my-esims", "/portal", "/orders", "/checkout/success"];

function under(path: string, bases: readonly string[]): boolean {
  return bases.some((base) => path === base || path.startsWith(`${base}/`));
}

/** Position of a tab in the bar (0 = Store). */
export function appTabIndex(id: AppTabId): number {
  return APP_TABS.findIndex((tab) => tab.id === id);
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
  // Receipts open from the Account tab.
  if (under(path, ACCOUNT) || /^\/portal\/orders\/[^/]+\/receipt$/.test(path)) return "account";
  if (under(path, ESIMS)) return "esims";
  return "shop";
}
