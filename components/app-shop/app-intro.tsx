"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AppLogoMark, AppWordmark } from "@/components/app-shop/store-parts";
import { reducedMotion, setAppOverlay } from "@/lib/app-store-view";

/** Shown once per app visit; `?intro=1` (Profile, "Play opening animation") shows it again. */
export const APP_INTRO_KEY = "esimprove:app-intro";
const EASE = "cubic-bezier(.2,.9,.25,1)";
const SPRING = "cubic-bezier(.3,1.3,.45,1)";

export function shouldPlayIntro(search: string, seen: string | null): boolean {
  return new URLSearchParams(search).get("intro") === "1" || seen !== "1";
}

/**
 * Android app only: the opening, like the demo. The original logo draws
 * itself, "Esimprove" types letter by letter, then the logo flies up into the
 * Store's header while the Store comes in behind it.
 */
export function AppIntro({ store, onDone }: { store: () => HTMLElement | null; onDone: () => void }) {
  const [on, setOn] = useState(true);
  const layer = useRef<HTMLDivElement>(null);
  const logo = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    try {
      window.sessionStorage.setItem(APP_INTRO_KEY, "1");
    } catch {
      // No session storage: it may play again next time.
    }
    const quick = reducedMotion();
    const root = store();
    const header = root?.querySelector<HTMLElement>(".es-shop-brand");
    header?.setAttribute("data-hidden", "");
    setAppOverlay(true);
    const wait = quick ? 50 : 2500;
    const main = document.getElementById("main");
    const blur = main?.animate(
      [
        { filter: "blur(18px)", transform: "scale(1.06)" },
        { filter: "blur(18px)", transform: "scale(1.06)" },
      ],
      { duration: wait, fill: "forwards" },
    );
    const timer = window.setTimeout(() => {
      blur?.cancel();
      const end = () => {
        header?.removeAttribute("data-hidden");
        setOn(false);
        onDone();
      };
      if (quick || !logo.current || !header) {
        setAppOverlay(false);
        end();
        return;
      }
      const from = logo.current.getBoundingClientRect();
      const to = header.getBoundingClientRect();
      const scale = to.width / Math.max(from.width, 1);
      const fly = logo.current.animate(
        [{ transform: "none" }, { transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(${scale})` }],
        { duration: 780, easing: "cubic-bezier(.65,0,.25,1)", fill: "forwards" },
      );
      backdrop.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 650, delay: 120, easing: "ease-out", fill: "forwards" });
      main?.animate([{ filter: "blur(18px)", transform: "scale(1.06)" }, { filter: "blur(0px)", transform: "none" }], {
        duration: 900,
        easing: EASE,
      });
      const at = (selector: string, frames: Keyframe[], delay: number, step: number, duration = 600, easing = EASE) =>
        root?.querySelectorAll(selector).forEach((element, index) =>
          element.animate(frames, { duration, delay: delay + index * step, easing, fill: "backwards" }),
        );
      at(".es-shop-pill", [{ opacity: 0, transform: "scaleX(.5)" }, { opacity: 1, transform: "none" }], 300, 0, 700, SPRING);
      at(".es-shop-avatar", [{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "none" }], 380, 0, 600, SPRING);
      at(".es-shop-chip", [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: "none" }], 450, 70, 550, SPRING);
      at(
        ".es-shop-card:nth-child(-n+2)",
        [
          { opacity: 0, filter: "blur(14px)", translate: "0 30px" },
          { opacity: 1, filter: "blur(0px)", translate: "0 0" },
        ],
        520,
        120,
        900,
      );
      at(".es-shop-dots", [{ opacity: 0 }, { opacity: 1 }], 900, 0, 500);
      at(".es-shop-rise", [{ opacity: 0, transform: "translateY(30px)" }, { opacity: 1, transform: "none" }], 850, 70, 600);
      window.setTimeout(() => setAppOverlay(false), 650);
      fly.onfinish = end;
    }, wait);
    return () => {
      window.clearTimeout(timer);
      blur?.cancel();
      header?.removeAttribute("data-hidden");
      setAppOverlay(false);
    };
    // Plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!on) return null;
  return createPortal(
    <div ref={layer} className="es-shop-intro" aria-hidden="true">
      <div ref={backdrop} className="es-shop-intro-bg">
        <i className="es-shop-blob es-shop-blob-1" />
        <i className="es-shop-blob es-shop-blob-2" />
        <i className="es-shop-blob es-shop-blob-3" />
      </div>
      <div ref={logo} className="es-shop-intro-logo">
        <AppLogoMark idPrefix="intro" />
        <AppWordmark letters />
      </div>
    </div>,
    document.body,
  );
}
