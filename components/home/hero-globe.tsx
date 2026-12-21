"use client";

import "./hero-globe.css";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { isAndroidAppSession } from "@/components/android-app-context";

const StoreGlobe = dynamic(() => import("@/components/app-shop/store-globe").then((m) => m.StoreGlobe), { ssr: false });

/**
 * Website home page: the app's picture (landmarks, globe and plane) beside the
 * headline. It is drawn in code and loads when the browser is idle, so it never
 * holds up the text or the search. The app has its own copy on the Store tab
 * and never downloads this one.
 */
export function HeroGlobe() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (isAndroidAppSession()) return;
    const start = () => setShow(true);
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(start, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(start, 300);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="es-hero-globe" aria-hidden="true">
      {show ? <StoreGlobe /> : null}
    </div>
  );
}
