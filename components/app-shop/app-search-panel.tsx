"use client";

import { useDeferredValue, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Box } from "@/components/app-shop/app-plan-page";
import { DestinationFlags } from "@/components/app-shop/store-parts";
import { useI18n } from "@/components/i18n-provider";
import { ltr, plansPhrase, searchShop, type PlayPrices } from "@/lib/app-shop-view";
import type { AppShopDestination } from "@/lib/app-shop-types";
import { boxOf, fromPrice, reducedMotion, setAppOverlay } from "@/lib/app-store-view";

const EASE = "cubic-bezier(.2,.9,.25,1)";
const SUGGESTED = 8;

/**
 * Clip of the open panel that leaves only the search bar's own place visible.
 * The panel stays where it is and is uncovered, so nothing is laid out again
 * while it moves.
 */
export function panelClip(panel: Box, bar: Box): string {
  const px = (value: number) => `${Math.max(0, value).toFixed(1)}px`;
  return (
    `inset(${px(bar.top - panel.top)} ${px(panel.left + panel.width - bar.left - bar.width)} ` +
    `${px(panel.top + panel.height - bar.top - bar.height)} ${px(bar.left - panel.left)} round 29px)`
  );
}
/** Fully open, with room around it so the shadow is not cut. */
const PANEL_OPEN = "inset(-80px -80px -80px -80px round 30px)";

/**
 * Android app only: the search bar opens into this panel (it grows from the
 * bar and shrinks back into it). Suggestions are the first countries of the
 * Store; typing searches every country, region and global plan by name, in
 * any of the four languages.
 */
export function AppSearchPanel({
  destinations,
  prices,
  from,
  findPill,
  onPick,
  onClosed,
}: {
  destinations: readonly AppShopDestination[];
  prices: PlayPrices;
  from: Box;
  findPill: () => Element | null;
  onPick: (destination: AppShopDestination, flag: Box) => void;
  onClosed: () => void;
}) {
  const { t, locale } = useI18n();
  const titleId = useId();
  const inputId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState("");
  const query = useDeferredValue(typed).trim();
  const closing = useRef(false);
  const restoreFocus = useRef<HTMLElement | null>(null);

  const target = () => ({
    top: Math.max(from.top - 6, 12),
    left: 12,
    width: window.innerWidth - 24,
    height: Math.min(window.innerHeight * 0.66, 560),
  });

  const results = query
    ? searchShop(destinations, query)
    : destinations.filter((destination) => destination.scope === "countries").slice(0, SUGGESTED);

  const close = (quick = false, then?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    const pill = findPill();
    const end = pill ? boxOf(pill) : from;
    const now = panel.current ? boxOf(panel.current) : target();
    const finish = () => {
      setAppOverlay(false);
      onClosed();
      then?.();
      if (!then) restoreFocus.current?.focus({ preventScroll: true });
    };
    scrim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: quick ? 150 : 350, fill: "forwards" });
    if (reducedMotion() || !panel.current) {
      finish();
      return;
    }
    const shrink = panel.current.animate(
      [
        { clipPath: PANEL_OPEN, opacity: 1 },
        { clipPath: panelClip(now, end), opacity: quick ? 0 : 1 },
      ],
      { duration: quick ? 200 : 320, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" },
    );
    shrink.onfinish = finish;
  };

  useLayoutEffect(() => {
    restoreFocus.current = document.activeElement as HTMLElement | null;
    setAppOverlay(true);
    if (reducedMotion()) return;
    const end = target();
    panel.current!.animate(
      [
        { clipPath: panelClip(end, from) },
        { clipPath: PANEL_OPEN },
      ],
      { duration: 400, easing: EASE },
    );
    scrim.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, fill: "backwards" });
    panel.current!.querySelectorAll(".es-shop-search-in").forEach((element, index) =>
      element.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], {
        duration: 340,
        delay: 90 + Math.min(index, 8) * 28,
        easing: EASE,
        fill: "backwards",
      }),
    );
    // Opens once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const focus = window.setTimeout(() => {
      if (window.matchMedia("(hover: hover)").matches) document.getElementById(inputId)?.focus({ preventScroll: true });
      else panel.current?.querySelector<HTMLElement>(".es-shop-search-close")?.focus({ preventScroll: true });
    }, 380);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(focus);
      setAppOverlay(false);
    };
    // Set up once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const end = typeof window === "undefined" ? null : target();
  return createPortal(
    <>
      <div ref={scrim} className="es-shop-scrim" onClick={() => close()} aria-hidden="true" />
      <div
        ref={panel}
        className="es-shop-search"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={end ? { top: end.top, left: end.left, width: end.width, height: end.height } : undefined}
      >
        <div className="es-shop-search-head es-shop-search-in">
          <h2 id={titleId}>{t("appStore.searchPanelTitle")}</h2>
          <button type="button" className="es-shop-search-close" aria-label={t("appShop.close")} onClick={() => close()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <label className="es-shop-search-field es-shop-search-in" htmlFor={inputId}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <span className="visually-hidden">{t("appSimple.searchTitle")}</span>
          <input
            id={inputId}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={t("appSimple.searchPlaceholder")}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <p className="es-shop-search-label es-shop-search-in" role="status">
          {query ? (results.length === 0 ? t("appShop.noResults", { query }) : "") : t("appStore.suggested")}
        </p>
        <div className="es-shop-search-results">
          {results.map((destination) => {
            const price = fromPrice(destination, prices, locale);
            return (
              <button
                key={destination.slug}
                type="button"
                className="es-shop-search-row es-shop-search-in"
                onClick={(event) => {
                  const flag = event.currentTarget.querySelector(".es-shop-search-flag") ?? event.currentTarget;
                  const box = boxOf(flag);
                  close(true, () =>
                    onPick(destination, { top: box.top - 10, left: box.left - 6, width: box.width + 12, height: box.height + 20 }),
                  );
                }}
              >
                <span className="es-shop-search-flag">
                  <DestinationFlags destination={destination} />
                </span>
                <span className="es-shop-search-text">
                  <b>{destination.name}</b>
                  {price ? t("appStore.fromPrice", { price: ltr(price.format(price.value)) }) : plansPhrase(t, destination.planCount)}
                </span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </button>
            );
          })}
        </div>
      </div>
    </>,
    document.body,
  );
}
