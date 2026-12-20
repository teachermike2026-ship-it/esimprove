/**
 * Light / dark theme for the website and the Android app (not the admin, which
 * has its own theme in components/admin/theme-toggle.tsx).
 *
 * By default the theme follows the phone or computer setting
 * (prefers-color-scheme). The sun/moon button in the header stores an explicit
 * choice under THEME_STORAGE_KEY, which then wins until it is changed again.
 * The resolved theme is written to <html data-theme="light|dark"> before the
 * first paint by themeBootScript(), so the page never flashes the wrong colours.
 */
export const THEME_STORAGE_KEY = "es_theme";
export const THEME_ATTRIBUTE = "data-theme";

/** The app's page colours (--app-bg in app/android-app-ui.css), for the phone's status bar. */
export const APP_BAR_COLORS = { light: "#f6f7f6", dark: "#0d1320" } as const;
/** Marks the app's own theme-color tag; the first one in the page wins. */
export const APP_BAR_ATTRIBUTE = "data-app-bar";

/**
 * Android app only, after the theme and app scripts: the status bar gets the
 * colour of the page. It was always white, so dark mode flashed a white bar.
 */
export function appBarBootScript(): string {
  return `(function(){try{var d=document.documentElement;if(d.getAttribute("data-android-app")!=="1")return;var m=document.createElement("meta");m.name="theme-color";m.setAttribute(${JSON.stringify(APP_BAR_ATTRIBUTE)},"");m.content=d.getAttribute(${JSON.stringify(THEME_ATTRIBUTE)})==="dark"?${JSON.stringify(APP_BAR_COLORS.dark)}:${JSON.stringify(APP_BAR_COLORS.light)};document.head.prepend(m)}catch(e){}})()`;
}

export type Theme = "light" | "dark";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

/** The stored choice wins; otherwise the device setting. */
export function resolveTheme(stored: unknown, systemPrefersDark: boolean): Theme {
  if (isTheme(stored)) return stored;
  return systemPrefersDark ? "dark" : "light";
}

/** Inline script for <body>: sets data-theme before the first paint. Skips /admin. */
export function themeBootScript(): string {
  return `(function(){try{var p=location.pathname;if(/^\\/(?:[a-z]{2}\\/)?admin(?:\\/|$)/.test(p))return;var s=null;try{s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})}catch(e){}var d=s==="dark"||(s!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute(${JSON.stringify(THEME_ATTRIBUTE)},d?"dark":"light")}catch(e){}})()`;
}
