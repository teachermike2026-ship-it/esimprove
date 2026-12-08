"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js (static assets + offline page only; see public/sw.js).
 * Production builds only, so local development never runs a stale worker.
 * NEXT_PUBLIC_SERVICE_WORKER=off at build time unregisters any installed
 * worker and clears its caches (rollback switch).
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    if (process.env.NEXT_PUBLIC_SERVICE_WORKER === "off") {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
        .then(() => (typeof caches === "undefined" ? undefined : caches.keys()))
        .then((keys) =>
          keys
            ? Promise.all(keys.filter((k) => k.startsWith("esimprove-")).map((k) => caches.delete(k)))
            : undefined,
        )
        .catch(() => undefined);
      return;
    }

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => undefined);
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
