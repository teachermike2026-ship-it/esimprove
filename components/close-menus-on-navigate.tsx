"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * The header's mobile navigation and account menu are <details> elements.
 * Client-side navigation keeps the header mounted, so an opened menu stayed
 * open over the next page. Close them whenever the route changes.
 */
export function CloseMenusOnNavigate() {
  const pathname = usePathname();

  useEffect(() => {
    document
      .querySelectorAll<HTMLDetailsElement>("details.es-mobile-nav[open], details.es-account[open]")
      .forEach((element) => {
        element.open = false;
      });
  }, [pathname]);

  return null;
}
