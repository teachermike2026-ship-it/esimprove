"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** The header's drop-down menus (all <details> elements). */
export const SITE_MENUS = "details.es-account, details.es-lang, details.es-mobile-nav";

function openMenus(selector: string): HTMLDetailsElement[] {
  return Array.from(document.querySelectorAll<HTMLDetailsElement>(selector)).filter((menu) => menu.open);
}

/**
 * Closes <details> drop-down menus the way people expect: a tap outside, Esc
 * (focus goes back to the menu's button), or picking a link or button inside.
 * A tap on the menu's own button still toggles it, as <details> always does.
 */
export function useDismissibleMenus(selector: string) {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      for (const menu of openMenus(selector)) {
        if (!target || !menu.contains(target)) {
          menu.open = false;
          continue;
        }
        // A choice inside the menu; a menu's own button (summary) is not a choice.
        if (target.closest("summary")) continue;
        const picked = target.closest("a[href], button, [role='menuitem']");
        if (picked && menu.contains(picked)) menu.open = false;
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      for (const menu of openMenus(selector)) {
        menu.open = false;
        menu.querySelector<HTMLElement>(":scope > summary")?.focus();
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [selector]);
}

/**
 * The header's menus are <details> elements. Client-side navigation keeps the
 * header mounted, so an opened menu stayed open over the next page: close them
 * whenever the route changes, and on outside taps, Esc and picking an item.
 */
export function CloseMenusOnNavigate() {
  const pathname = usePathname();
  useDismissibleMenus(SITE_MENUS);

  useEffect(() => {
    for (const menu of openMenus(SITE_MENUS)) menu.open = false;
  }, [pathname]);

  return null;
}
