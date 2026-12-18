"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, type PointerEvent, type ReactNode } from "react";
import { addToCartAction } from "@/app/actions/cart";
import { CheckIcon } from "@/components/icons";
import { useI18n } from "@/components/i18n-provider";
import { PlayBillingBuy } from "@/components/play-billing-buy";
import type { AppShopPlan } from "@/lib/app-shop-types";

/** Length of the slide; keep in step with --sheet-slide in app/android-app-shop.css. */
const SLIDE_MS = 320;
/** Let go past this distance (px), or faster than this speed (px/ms), and the sheet closes. */
const CLOSE_DISTANCE = 110;
const CLOSE_SPEED = 0.6;

/** True when letting go of a swipe should close the sheet. */
export function swipeCloses(distance: number, milliseconds: number): boolean {
  if (distance <= 0) return false;
  return distance > CLOSE_DISTANCE || (distance > 24 && distance / Math.max(milliseconds, 1) > CLOSE_SPEED);
}

/**
 * Android app only: one plan, sliding up from the bottom of the Shop screen.
 * A modal <dialog>, so the page behind cannot be used or reached by keyboard.
 * It closes with a swipe down, a tap on the dark area, Escape, the close
 * button or the phone's back button (it adds one history entry for that).
 * "Buy now" starts the same purchase as the plan page: Google Play
 * (PlayBillingBuy) or, where the app sells through the website, its checkout.
 */
export function PlanSheet({
  plan,
  name,
  flag,
  data,
  price,
  onClosed,
}: {
  plan: AppShopPlan;
  name: string;
  flag: ReactNode;
  data: string;
  price: string | null;
  onClosed: () => void;
}) {
  const { t, href } = useI18n();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const hasEntry = useRef(false);
  const drag = useRef<{ id: number; y: number; at: number; moving: boolean } | null>(null);
  const closed = useRef(onClosed);
  useEffect(() => {
    closed.current = onClosed;
  });

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const element = dialog.current;
    if (panel.current) panel.current.style.transform = "";
    element?.setAttribute("data-leaving", "");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        element?.close();
        closed.current();
      },
      reduced ? 0 : SLIDE_MS,
    );
    // Take back the history entry, unless the back button already did.
    if (hasEntry.current) {
      hasEntry.current = false;
      window.history.back();
    }
  }, []);

  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    // One entry per sheet, also when React runs this effect twice in development.
    if (!hasEntry.current) {
      window.history.pushState(window.history.state, "");
      hasEntry.current = true;
    }
    const onBack = () => {
      hasEntry.current = false;
      leave();
    };
    window.addEventListener("popstate", onBack);
    return () => {
      window.removeEventListener("popstate", onBack);
      root.style.overflow = overflow;
    };
  }, [leave]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || leaving.current) return;
    // A sheet taller than the screen scrolls; it is then dragged by its top part only.
    const scrolls = event.currentTarget.scrollHeight > event.currentTarget.clientHeight + 1;
    if (scrolls && !(event.target as Element).closest("[data-sheet-grab]")) return;
    drag.current = { id: event.pointerId, y: event.clientY, at: event.timeStamp, moving: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held || held.id !== event.pointerId) return;
    const distance = event.clientY - held.y;
    if (!held.moving) {
      // A small movement is still a tap on a button.
      if (Math.abs(distance) < 8) return;
      held.moving = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.setAttribute("data-dragging", "");
    }
    event.currentTarget.style.transform = `translateY(${Math.max(0, distance)}px)`;
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    drag.current = null;
    if (!held?.moving || held.id !== event.pointerId) return;
    event.currentTarget.removeAttribute("data-dragging");
    if (event.type === "pointerup" && swipeCloses(event.clientY - held.y, event.timeStamp - held.at)) leave();
    else event.currentTarget.style.transform = "";
  };

  const boxes = [
    { label: t("appShop.boxData"), value: data },
    { label: t("appShop.boxDays"), value: String(plan.days) },
    ...(price ? [{ label: t("appShop.boxPrice"), value: <span dir="ltr">{price}</span> }] : []),
  ];
  const startText =
    plan.start === "connect" ? "appShop.checkConnect" : plan.start === "install" ? "appShop.checkInstall" : "appShop.checkBefore";
  const checks = [
    t(startText),
    // A guest gives no email address: their QR code is on the private order page only.
    t("appShop.checkQr"),
    t("appShop.checkSim"),
  ];

  return (
    <dialog
      ref={dialog}
      className="es-sheet"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
      onClose={leave}
      onClick={(event) => {
        if (event.target === event.currentTarget) leave();
      }}
    >
      <div
        ref={panel}
        className="es-sheet-panel"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <div className="es-sheet-top" data-sheet-grab="">
          <span className="es-sheet-grip" aria-hidden="true" />
          <div className="es-sheet-head">
            {flag}
            <h2 id={titleId}>
              <span>{name}</span> <span className="es-sheet-data">{data}</span>
            </h2>
            <button type="button" className="es-sheet-close" aria-label={t("appShop.close")} onClick={leave}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M7 7l10 10M17 7 7 17" />
              </svg>
            </button>
          </div>
        </div>
        <dl className="es-sheet-boxes">
          {boxes.map((box) => (
            <div key={box.label}>
              <dt>{box.label}</dt>
              <dd>
                <bdi>{box.value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
        <ul className="es-sheet-checks">
          {checks.map((text) => (
            <li key={text}>
              <CheckIcon aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
        <div className="es-sheet-buy">
          {plan.productId ? (
            <PlayBillingBuy productId={plan.productId} buyLabel={t("appShop.buyNow")} hidePrice />
          ) : plan.priceMinor !== undefined ? (
            <form action={addToCartAction} data-analytics-cart-add>
              <input type="hidden" name="planId" value={plan.id} />
              <input type="hidden" name="quantity" value="1" />
              <input type="hidden" name="checkout" value="1" />
              <button className="button button-wide" type="submit">
                {t("appShop.buyNow")}
              </button>
            </form>
          ) : (
            <Link className="button button-wide" href={href(`/plans/${plan.slug}`)} prefetch={false}>
              {t("appShop.details")}
            </Link>
          )}
          <p className="es-sheet-compat">
            <Link href={href("/compatibility")} prefetch={false}>
              {t("appSimple.compatible")}
            </Link>
          </p>
        </div>
      </div>
    </dialog>
  );
}
