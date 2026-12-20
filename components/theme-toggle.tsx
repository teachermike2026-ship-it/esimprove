"use client";

import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { APP_BAR_ATTRIBUTE, APP_BAR_COLORS, THEME_ATTRIBUTE, THEME_STORAGE_KEY, resolveTheme, type Theme } from "@/lib/theme";

const listeners = new Set<() => void>();

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches
    : false;
}

function storedTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function currentTheme(): Theme {
  return resolveTheme(storedTheme(), systemPrefersDark());
}

function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute(THEME_ATTRIBUTE, theme);
  // Android app only: the status bar follows (appBarBootScript made the tag).
  document.querySelector(`meta[${APP_BAR_ATTRIBUTE}]`)?.setAttribute("content", APP_BAR_COLORS[theme]);
}

function subscribe(listener: () => void): () => void {
  // Follows the device setting live until the visitor picks a theme.
  const onChange = () => {
    applyTheme(currentTheme());
    listener();
  };
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  media?.addEventListener("change", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
    media?.removeEventListener("change", onChange);
  };
}

const getServerSnapshot = (): Theme => "light";

/** The theme the page shows now; follows the header button and the device setting. */
export function usePageTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme, getServerSnapshot);
}

/**
 * Sun / moon button in the header. The theme is applied before the first paint
 * by themeBootScript() (lib/theme.ts); this button only mirrors it and stores
 * the visitor's choice. Both icons are rendered and CSS shows the right one, so
 * the server HTML never has to guess the theme.
 */
export function ThemeToggle({ toDarkLabel, toLightLabel }: { toDarkLabel: string; toLightLabel: string }) {
  const theme = usePageTheme();

  // Re-apply after React's development remount; a no-op in production.
  useLayoutEffect(() => {
    applyTheme(currentTheme());
  }, []);

  const toggle = useCallback(() => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Blocked storage must not break the button; the theme still changes.
    }
    applyTheme(next);
    for (const listener of listeners) listener();
  }, []);

  const label = theme === "dark" ? toLightLabel : toDarkLabel;
  return (
    <button
      type="button"
      className="es-theme-toggle"
      onClick={toggle}
      aria-label={label}
      title={label}
      aria-pressed={theme === "dark"}
      data-theme-toggle=""
    >
      <svg className="es-theme-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
      </svg>
      <svg className="es-theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    </button>
  );
}
