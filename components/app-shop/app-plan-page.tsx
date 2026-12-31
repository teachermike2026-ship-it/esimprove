"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { swipeCloses } from "@/components/app-shop/plan-sheet";
import { BuyButton, CardArt, GlassButton, HeartButton } from "@/components/app-shop/store-parts";
import { useI18n } from "@/components/i18n-provider";
import { appDaysPhrase } from "@/lib/app-plan-line";
import { planDataText, plansPhrase, type PlayPrices } from "@/lib/app-shop-view";
import type { AppShopDestination } from "@/lib/app-shop-types";
import { countUp, planPrice, reducedMotion, setAppOverlay, startPlan } from "@/lib/app-store-view";

const EASE = "cubic-bezier(.2,.9,.25,1)";
const SPRING = "cubic-bezier(.3,1.3,.45,1)";

export type Box = { top: number; left: number; width: number; height: number };

/**
 * Keyframe that puts the full-width picture exactly over a box (card or flag).
 * Only transform and clip-path change, so the phone does not lay out or draw
 * the page again on every frame, as it did with top, left, width and height.
 */
export function heroFrame(box: Box, view: { width: number; height: number }, radius: number): { transform: string; clipPath: string } {
  const scale = Math.max(box.width / view.width, box.height / view.height, 0.01);
  const extraX = (view.width * scale - box.width) / 2;
  const extraY = (view.height * scale - box.height) / 2;
  const px = (value: number) => `${(value / scale).toFixed(2)}px`;
  return {
    transform: `translate(${(box.left - extraX).toFixed(2)}px, ${(box.top - extraY).toFixed(2)}px) scale(${scale.toFixed(5)})`,
    clipPath: `inset(${px(extraY)} ${px(extraX)} round ${px(radius)})`,
  };
}

const HERO_FULL = { transform: "translate(0px, 0px) scale(1)", clipPath: "inset(0px 0px round 0px)" };

function Icon({ d, width = 2 }: { d: string; width?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

function heroSize(element: HTMLElement): { width: number; height: number } {
  return { width: element.offsetWidth || window.innerWidth, height: element.offsetHeight || window.innerHeight * 0.46 };
}

const SIGNAL = "M5 20v-3M10 20v-7M15 20v-11M20 20V5";
const WIFI = "M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M12 20h.01";
const QR = "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 20h2M20 14v2";
const BOLT = "M13 3L5 14h6l-1 7 8-11h-6z";
const LOCK = "M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3";
const SIM = "M8 3h7l4 4v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9.5 11h5v6h-5z";
const BACK = "M15 5l-7 7 7 7";
const CHECK = "M5 12.5l4.5 4.5L19 7.5";

/**
 * Android app only: a destination's plan page. It grows out of the tapped
 * card (or search result), the sheet rises with a spring, and it shrinks back
 * into the card when closed: back button, phone back, Escape or a pull down
 * on the handle. Plans, prices and facts are the real ones from the catalogue
 * and Google Play; nothing on it is made up.
 */
export function AppPlanPage({
  destination,
  from,
  fromCard,
  prices,
  liked,
  findTarget,
  onClosed,
}: {
  destination: AppShopDestination;
  /** Where it grows from. */
  from: Box;
  /** Grown from a big card (rounder corners). */
  fromCard: boolean;
  prices: PlayPrices;
  liked: boolean;
  /** Where to shrink back to, if that place is still on the screen. */
  findTarget: () => Element | null;
  onClosed: () => void;
}) {
  const { t, href, locale } = useI18n();
  const titleId = useId();
  const hero = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const priceRef = useRef<HTMLElement>(null);
  const backButton = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(() => {
    const first = startPlan(destination);
    return Math.max(0, destination.plans.findIndex((plan) => plan === first));
  });
  const [note, setNote] = useState<string | null>(null);
  const closing = useRef(false);
  const hasEntry = useRef(false);
  const dim = useRef<Animation | null>(null);
  const opening = useRef<Animation[]>([]);
  const drag = useRef<{ id: number; y: number; at: number; dy: number } | null>(null);
  const closedRef = useRef(onClosed);
  useEffect(() => {
    closedRef.current = onClosed;
  });

  const plan = destination.plans[selected] ?? null;
  const price = plan ? planPrice(plan, prices, locale) : null;
  const planLine = plan ? `${planDataText(t, plan)} · ${appDaysPhrase(t, plan.days)}` : "";

  const close = useCallback(
    (startY = 0) => {
      if (closing.current) return;
      closing.current = true;
      for (const animation of opening.current) animation.cancel();
      if (hasEntry.current) {
        hasEntry.current = false;
        window.history.back();
      }
      const quick = reducedMotion();
      const target = findTarget();
      const visible = target && target.getBoundingClientRect().width > 0;
      const box = visible
        ? (() => {
            const rect = target.getBoundingClientRect();
            return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
          })()
        : { top: window.innerHeight * 0.3, left: window.innerWidth * 0.1, width: window.innerWidth * 0.8, height: window.innerHeight * 0.3 };
      const radius = fromCard ? 30 : 20;
      const finish = () => {
        dim.current?.cancel();
        dim.current = null;
        const main = document.getElementById("main");
        if (main) for (const animation of main.getAnimations()) animation.cancel();
        setAppOverlay(false);
        document.documentElement.style.removeProperty("overflow");
        closedRef.current();
        if (visible) (target as HTMLElement).animate([{ filter: "brightness(1.08)" }, { filter: "none" }], { duration: 300 });
      };
      if (quick) {
        finish();
        return;
      }
      dim.current?.reverse();
      setAppOverlay(false);
      sheet.current?.animate([{ transform: `translateY(${startY}px)` }, { transform: "translateY(105%)" }], {
        duration: 320,
        easing: "cubic-bezier(.5,0,.8,.4)",
        fill: "forwards",
      });
      bar.current?.animate([{ transform: "none" }, { transform: "translateY(110%)" }], { duration: 300, easing: "ease-in", fill: "forwards" });
      top.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" });
      const shrink = hero.current?.animate(
        [
          { ...HERO_FULL, transformOrigin: "0 0", opacity: 1 },
          { ...heroFrame(box, heroSize(hero.current!), radius), transformOrigin: "0 0", opacity: visible ? 1 : 0 },
        ],
        { duration: 420, delay: 60, easing: "cubic-bezier(.5,0,.15,1)", fill: "forwards" },
      );
      if (shrink) shrink.onfinish = finish;
      else finish();
    },
    [findTarget, fromCard],
  );

  // Open: grow from the card, the sheet rises, the page behind steps back.
  useLayoutEffect(() => {
    setAppOverlay(true);
    document.documentElement.style.overflow = "hidden";
    if (!hasEntry.current) {
      window.history.pushState(window.history.state, "");
      hasEntry.current = true;
    }
    backButton.current?.querySelector("button")?.focus({ preventScroll: true });
    if (reducedMotion()) return;
    const radius = fromCard ? 30 : 20;
    opening.current = [
      hero.current!.animate(
        [
          { ...heroFrame(from, heroSize(hero.current!), radius), transformOrigin: "0 0" },
          { ...HERO_FULL, transformOrigin: "0 0" },
        ],
        { duration: 460, easing: EASE },
      ),
      sheet.current!.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 520, delay: 40, easing: SPRING, fill: "backwards" }),
      bar.current!.animate([{ transform: "translateY(110%)" }, { transform: "none" }], { duration: 460, delay: 160, easing: SPRING, fill: "backwards" }),
      top.current!.animate([{ opacity: 0, transform: "scale(.7)" }, { opacity: 1, transform: "none" }], {
        duration: 360,
        delay: 200,
        easing: SPRING,
        fill: "backwards",
      }),
    ];
    sheet.current!.querySelectorAll(".es-shop-pp-in").forEach((element, index) =>
      element.animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], {
        duration: 400,
        delay: 120 + index * 30,
        easing: EASE,
        fill: "backwards",
      }),
    );
    const main = document.getElementById("main");
    if (main) {
      for (const animation of main.getAnimations()) animation.cancel();
      dim.current = main.animate([{ transform: "none", opacity: 1 }, { transform: "scale(.93)", opacity: 0.35 }], {
        duration: 520,
        easing: EASE,
        fill: "forwards",
      });
    }
    // Runs once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The price counts up when the page opens.
  useEffect(() => {
    if (price) countUp(priceRef.current, 0, price.value, 900, price.format);
    // Only when the page opens and when Google's prices arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [price?.value]);

  // Phone back button and Escape close the page; it never stays half open.
  useEffect(() => {
    const onBack = () => {
      hasEntry.current = false;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("popstate", onBack);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onBack);
      window.removeEventListener("keydown", onKey);
      setAppOverlay(false);
      document.documentElement.style.removeProperty("overflow");
      const main = document.getElementById("main");
      if (main) for (const animation of main.getAnimations()) animation.cancel();
    };
  }, [close]);

  const pick = (index: number) => {
    if (index === selected) return;
    const before = plan ? planPrice(plan, prices, locale) : null;
    const after = destination.plans[index] ? planPrice(destination.plans[index]!, prices, locale) : null;
    setSelected(index);
    setNote(null);
    if (after) countUp(priceRef.current, before?.value ?? 0, after.value, 500, after.format);
  };

  const onGrab = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    drag.current = { id: event.pointerId, y: event.clientY, at: event.timeStamp, dy: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held || held.id !== event.pointerId) return;
    held.dy = Math.max(0, event.clientY - held.y);
    sheet.current!.style.transform = `translateY(${held.dy}px)`;
    hero.current!.style.transform = `scale(${1 + held.dy / 2000})`;
  };
  const onLetGo = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    drag.current = null;
    if (!held || held.id !== event.pointerId) return;
    hero.current!.style.transform = "";
    if (event.type === "pointerup" && swipeCloses(held.dy, event.timeStamp - held.at)) {
      sheet.current!.style.transform = "";
      close(held.dy);
      return;
    }
    sheet.current!.style.transform = "";
    if (held.dy > 0 && !reducedMotion()) {
      sheet.current!.animate([{ transform: `translateY(${held.dy}px)` }, { transform: "none" }], { duration: 450, easing: SPRING });
    }
  };

  const facts = [
    destination.speed ? { icon: SIGNAL, value: destination.speed, label: t("appStore.network") } : null,
    destination.hotspot ? { icon: WIFI, value: t("appShop.hotspot"), label: t("appStore.shareData") } : null,
    { icon: QR, value: t("appStore.qr"), label: t("appStore.qrLabel") },
  ].filter((fact): fact is { icon: string; value: string; label: string } => fact !== null);
  const startText =
    plan?.start === "connect" ? "appShop.checkConnect" : plan?.start === "install" ? "appShop.checkInstall" : "appShop.checkBefore";
  const goodToKnow = [
    { icon: BOLT, text: t(startText) },
    { icon: QR, text: t("appShop.checkQr") },
    { icon: SIM, text: t("appShop.checkSim") },
    { icon: LOCK, text: t("appStore.noContract") },
  ];
  const networks = destination.networks.join(", ") + (destination.moreNetworks > 0 ? ` +${destination.moreNetworks}` : "");

  return createPortal(
    <div className="es-shop-pp" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div ref={hero} className="es-shop-pp-hero">
        <CardArt destination={destination} eager />
      </div>
      <div ref={top} className="es-shop-pp-top">
        <div ref={backButton}>
          <GlassButton label={t("appStore.back")} onClick={() => close()}>
            <Icon d={BACK} width={2.4} />
          </GlassButton>
        </div>
        <HeartButton slug={destination.slug} name={destination.name} liked={liked} className="es-shop-heart-glass" />
      </div>
      <div ref={sheet} className="es-shop-pp-sheet">
        <div className="es-shop-pp-grab" onPointerDown={onGrab} onPointerMove={onMove} onPointerUp={onLetGo} onPointerCancel={onLetGo}>
          <span aria-hidden="true" />
        </div>
        <h1 id={titleId} className="es-shop-pp-in">
          {destination.name}
        </h1>
        <p className="es-shop-pp-meta es-shop-pp-in">{plansPhrase(t, destination.planCount)}</p>
        <div className="es-shop-pp-facts es-shop-pp-in" style={{ "--n": facts.length } as CSSProperties}>
          {facts.map((fact) => (
            <div key={fact.value} className="es-shop-pp-fact">
              <Icon d={fact.icon} />
              <b dir="auto">{fact.value}</b>
              {fact.label}
            </div>
          ))}
        </div>
        {networks ? (
          <div className="es-shop-pp-networks es-shop-pp-in">
            <span className="es-shop-pp-networks-icon">
              <Icon d={SIGNAL} width={2.4} />
            </span>
            <div>
              <b dir="auto">{networks}</b>
              {t("appStore.networks")}
            </div>
          </div>
        ) : null}
        <h2 className="es-shop-pp-in">{t("appStore.choosePlan")}</h2>
        <div className="es-shop-pp-plans es-shop-pp-in">
          {destination.plans.map((option, index) => {
            const optionPrice = planPrice(option, prices, locale);
            return (
              <button
                key={option.slug}
                type="button"
                className="es-shop-pp-plan"
                aria-pressed={index === selected}
                onClick={() => pick(index)}
              >
                <i aria-hidden="true">
                  <Icon d={CHECK} width={3} />
                </i>
                {option.label ? <em>{option.label}</em> : null}
                <b>{planDataText(t, option)}</b>
                <small>{appDaysPhrase(t, option.days)}</small>
                {option.tags?.length ? <small>{option.tags.join(" · ")}</small> : null}
                {optionPrice ? <span dir="ltr">{optionPrice.format(optionPrice.value)}</span> : null}
              </button>
            );
          })}
        </div>
        {destination.planCount > destination.plans.length ? (
          <p className="es-shop-pp-compat es-shop-pp-in">
            <Link href={href(`/destinations/${destination.slug}`)} prefetch={false}>
              {t("catalog.seeAllPlans", { count: destination.planCount })}
            </Link>
          </p>
        ) : null}
        <h2 className="es-shop-pp-in">{t("appStore.goodToKnow")}</h2>
        <div className="es-shop-pp-feats es-shop-pp-in">
          {goodToKnow.map((item) => (
            <div key={item.text} className="es-shop-pp-feat">
              <Icon d={item.icon} />
              {item.text}
            </div>
          ))}
        </div>
        {plan?.playUsd !== undefined ? <p className="es-shop-pp-usd es-shop-pp-in">{t("appStore.usdNote")}</p> : null}
        <p className="es-shop-pp-compat es-shop-pp-in">
          <Link href={href("/compatibility")} prefetch={false}>
            {t("appSimple.compatible")}
          </Link>
        </p>
      </div>
      <div ref={bar} className="es-shop-pp-bar">
        <div>
          <b ref={priceRef} dir="ltr">
            {price ? price.format(price.value) : ""}
          </b>
          <small role="status" data-note={note ? "" : undefined}>
            {note ?? planLine}
          </small>
        </div>
        <BuyButton
          plan={plan}
          label={t("appShop.buyNow")}
          big
          onNote={setNote}
          onDone={() => setNote(t("appStore.ready"))}
        />
      </div>
    </div>,
    document.body,
  );
}
