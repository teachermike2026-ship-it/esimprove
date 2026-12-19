"use client";

import Link from "next/link";
import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { Box } from "@/components/app-shop/app-plan-page";
import { AppLogoMark, AppWordmark, BuyButton, CardArt, DestinationFlags, HeartButton } from "@/components/app-shop/store-parts";
import { isAndroidAppSession } from "@/components/android-app-context";
import { useI18n } from "@/components/i18n-provider";
import { APP_CHECK_EVENT } from "@/lib/android-app";
import { useLikes } from "@/lib/app-likes";
import { loadShop, rememberedShop, storedShop } from "@/lib/app-shop-data";
import { appDaysPhrase } from "@/lib/app-plan-line";
import { planDataText, plansPhrase, type PlayPrices } from "@/lib/app-shop-view";
import { APP_SHOP_SCOPES, type AppShopDestination, type AppShopScope } from "@/lib/app-shop-types";
import { boxOf, countUp, fromPrice, reducedMotion, startPlan, type CountingPrice } from "@/lib/app-store-view";
import { fetchPlayPrices, playPricesAvailable } from "@/lib/play-billing/client-prices";

/** Loaded only when opened, so website visitors never download them. */
const AppPlanPage = dynamic(() => import("@/components/app-shop/app-plan-page").then((m) => m.AppPlanPage), { ssr: false });
const AppSearchPanel = dynamic(() => import("@/components/app-shop/app-search-panel").then((m) => m.AppSearchPanel), { ssr: false });
const AppIntro = dynamic(() => import("@/components/app-shop/app-intro").then((m) => m.AppIntro), { ssr: false });

/** Destinations whose Google Play prices are asked for together (up to 4 plans each, 20 products per request). */
const PRICE_CHUNK = 5;
/** Big swipeable cards at the top of the Store; every destination is in the list below. */
const CARDS = 8;
/** Rows drawn at once; the rest of the list follows while the phone is idle, ahead of the scrolling. */
const FIRST_ROWS = 12;
const MORE_ROWS = 30;
/**
 * Rows are kept in groups, and a group off the screen is not drawn. One group
 * at a time costs the phone far less while scrolling than one row at a time.
 */
const ROW_GROUP = 10;

function inGroups<T>(items: T[]): T[][] {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += ROW_GROUP) groups.push(items.slice(index, index + ROW_GROUP));
  return groups;
}

/** Runs when the phone has nothing else to do. Returns the cancel. */
function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 400 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 60);
  return () => window.clearTimeout(id);
}

/** A price that counts up from zero the first time it is known, like the demo. */
function CountedPrice({ price, label }: { price: CountingPrice | null; label?: (text: string) => string }) {
  const ref = useRef<HTMLElement>(null);
  const shown = useRef(false);
  useEffect(() => {
    if (!price || !ref.current) return;
    const write = (value: number) => (label ? label(price.format(value)) : price.format(value));
    if (shown.current) {
      ref.current.textContent = write(price.value);
      return;
    }
    shown.current = true;
    countUp(ref.current, 0, price.value, 900, write);
  }, [price, label]);
  if (!price) return null;
  return (
    <b ref={ref} className="es-shop-price" dir="ltr">
      {label ? label(price.format(price.value)) : price.format(price.value)}
    </b>
  );
}

function networksText(destination: AppShopDestination): string {
  return destination.networks.join(", ") + (destination.moreNetworks > 0 ? ` +${destination.moreNetworks}` : "");
}

type Opener = (destination: AppShopDestination, from: Element, fromCard: boolean) => void;

const StoreCard = memo(function StoreCard({
  destination,
  index,
  liked,
  price,
  onOpen,
}: {
  destination: AppShopDestination;
  index: number;
  liked: boolean;
  price: CountingPrice | null;
  onOpen: Opener;
}) {
  const { t } = useI18n();
  const tag = destination.speed || plansPhrase(t, destination.planCount);
  const networks = networksText(destination);
  const fromLabel = useCallback((text: string) => t("appStore.fromPrice", { price: text }), [t]);
  return (
    <div className="es-shop-card" data-slug={destination.slug}>
      <button
        type="button"
        className="es-shop-card-open"
        onClick={(event) => onOpen(destination, event.currentTarget.closest(".es-shop-card")!, true)}
      >
        <CardArt destination={destination} eager={index < 2} />
        <span className="es-shop-tag" dir="auto">
          {tag}
        </span>
        <span className="es-shop-card-info">
          {/* Name first and in full; the price sits under it, so a long price never cuts the name. */}
          <span className="es-shop-card-text">
            <b className="es-shop-card-name">{destination.name}</b>
            <CountedPrice price={price} label={fromLabel} />
            <small dir="auto">{networks || plansPhrase(t, destination.planCount)}</small>
          </span>
          <span className="es-shop-card-end">
            <span className="es-shop-go" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </span>
          </span>
        </span>
      </button>
      <HeartButton slug={destination.slug} name={destination.name} liked={liked} className="es-shop-heart-glass es-shop-card-heart" />
    </div>
  );
});

interface RowProps {
  destination: AppShopDestination;
  liked: boolean;
  prices: PlayPrices;
  onOpen: Opener;
}

/** With 200 countries in the list, only the rows that really change render again. */
function sameRow(before: RowProps, after: RowProps): boolean {
  const plan = startPlan(after.destination);
  return (
    before.destination === after.destination &&
    before.liked === after.liked &&
    before.onOpen === after.onOpen &&
    (before.prices === after.prices || !plan?.productId || before.prices.get(plan.productId) === after.prices.get(plan.productId))
  );
}

const StoreRow = memo(function StoreRow({ destination, liked, prices, onOpen }: RowProps) {
  const { t, locale } = useI18n();
  const plan = startPlan(destination);
  const price = plan ? fromPrice({ ...destination, plans: [plan] }, prices, locale) : null;
  return (
    <li className="es-shop-row" data-slug={destination.slug}>
      <button
        type="button"
        className="es-shop-row-open"
        onClick={(event) => onOpen(destination, event.currentTarget.querySelector(".es-shop-flag") ?? event.currentTarget, false)}
      >
        <span className="es-shop-flag">
          <DestinationFlags destination={destination} />
        </span>
        <span className="es-shop-row-text">
          <b>{destination.name}</b>
          <small>
            {plan ? `${planDataText(t, plan)} · ${appDaysPhrase(t, plan.days)}` : plansPhrase(t, destination.planCount)}
            {price ? (
              <>
                {" · "}
                <bdi dir="ltr">{price.format(price.value)}</bdi>
              </>
            ) : null}
          </small>
        </span>
      </button>
      <HeartButton slug={destination.slug} name={destination.name} liked={liked} />
      <BuyButton plan={plan} label={t("appStore.buy")} />
    </li>
  );
}, sameRow);

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; destinations: AppShopDestination[] };
type Open = { destination: AppShopDestination; from: Box; fromCard: boolean };

/**
 * Android app only: the Store tab, laid out and moving like the "Esimprove app
 * animations demo" but with the app's own colours, the original logo and the
 * real plans. Rendered with `hidden` on the home page and shown in app tabs
 * (app/android-app-shop.css), where it replaces the website home. Its data
 * loads only inside the app, so the website is unchanged.
 */
export function AppShop() {
  const { t, href, locale } = useI18n();
  // Back from another tab: the list is still in memory and shows at once.
  const [load, setLoad] = useState<Load>(() => {
    const destinations = rememberedShop(locale);
    return destinations ? { state: "ready", destinations } : { state: "loading" };
  });
  const [attempt, setAttempt] = useState(0);
  const [scope, setScope] = useState<AppShopScope>("countries");
  const [prices, setPrices] = useState<PlayPrices>(() => new Map());
  const [open, setOpen] = useState<Open | null>(null);
  const [search, setSearch] = useState<Box | null>(null);
  const [intro, setIntro] = useState(false);
  const [slide, setSlide] = useState(0);
  const [rows, setRows] = useState(FIRST_ROWS);
  const likes = useLikes();
  const liked = useMemo(() => new Set(likes), [likes]);
  const root = useRef<HTMLElement>(null);
  const carousel = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;
    let started = false;
    const start = () => {
      if (started || !isAndroidAppSession()) return;
      started = true;
      // The opening plays only when asked for (Profile, "Play opening animation"):
      // at app start the Android splash already shows the logo, and playing it
      // again over the Store looked like a second load and hid the cookie bar.
      if (new URLSearchParams(window.location.search).get("intro") === "1") setIntro(true);
      const show = (destinations: AppShopDestination[]) =>
        setLoad((now) => (now.state === "ready" && now.destinations === destinations ? now : { state: "ready", destinations }));
      const before = storedShop(locale);
      if (before) show(before);
      void loadShop(locale).then(
        (destinations) => {
          if (!cancelled) show(destinations);
        },
        () => {
          if (!cancelled && !before) setLoad({ state: "error" });
        },
      );
    };
    start();
    // The app can also be recognised a moment later (Google Play checkout check).
    window.addEventListener(APP_CHECK_EVENT, start);
    return () => {
      cancelled = true;
      window.removeEventListener(APP_CHECK_EVENT, start);
    };
  }, [locale, attempt]);

  const all = useMemo(() => (load.state === "ready" ? load.destinations : []), [load]);
  const shown = useMemo(() => all.filter((destination) => destination.scope === scope), [all, scope]);
  const cards = useMemo(() => shown.slice(0, CARDS), [shown]);

  // The long list is drawn in steps, so opening the Store never freezes the screen.
  useEffect(() => {
    if (rows >= shown.length) return;
    return whenIdle(() => startTransition(() => setRows((count) => count + MORE_ROWS)));
  }, [rows, shown]);

  // Google Play's prices, a few destinations at a time from the top of the list.
  useEffect(() => {
    if (shown.length === 0 || !playPricesAvailable()) return;
    let cancelled = false;
    void (async () => {
      for (let index = 0; index < shown.length; index += PRICE_CHUNK) {
        const ids = shown
          .slice(index, index + PRICE_CHUNK)
          .flatMap((destination) => destination.plans.flatMap((plan) => plan.productId ?? []));
        try {
          const found = await fetchPlayPrices(ids);
          if (cancelled) return;
          setPrices((current) => ([...found.keys()].every((id) => current.has(id)) ? current : new Map([...current, ...found])));
        } catch {
          // Google Play refused or is unavailable: the cards stay without a price.
          return;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shown]);

  // The cards tilt and shrink as they leave the middle, like the demo.
  useEffect(() => {
    const track = carousel.current;
    if (!track) return;
    const still = reducedMotion();
    let frame = 0;
    const tilt = () => {
      frame = 0;
      const middle = track.getBoundingClientRect();
      const centre = middle.left + middle.width / 2;
      let nearest = 0;
      let best = Infinity;
      // Read every position first, then write: mixing them makes the phone lay out the page 8 times a frame.
      const deck = [...track.querySelectorAll<HTMLElement>(".es-shop-card")];
      const boxes = deck.map((card) => ({ left: card.offsetLeft - track.scrollLeft, width: card.offsetWidth }));
      deck.forEach((card, index) => {
        const box = boxes[index]!;
        const offset = (middle.left + box.left + box.width / 2 - centre) / box.width;
        if (Math.abs(offset) < best) {
          best = Math.abs(offset);
          nearest = index;
        }
        if (still) return;
        const k = Math.max(-1, Math.min(1, offset));
        card.style.transform = `rotateY(${(-k * 16).toFixed(2)}deg) scale(${(1 - Math.abs(k) * 0.08).toFixed(3)})`;
      });
      setSlide(nearest);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(tilt);
    };
    tilt();
    track.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      track.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [cards]);

  const openPlan = useCallback<Opener>((destination, from, fromCard) => {
    setOpen({ destination, from: boxOf(from), fromCard });
  }, []);

  // A plan opened from My eSIMs (Liked plans): /?open=<slug>.
  useEffect(() => {
    if (all.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("open");
    if (!slug) return;
    params.delete("open");
    const rest = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
    const destination = all.find((item) => item.slug === slug);
    if (!destination) return;
    const width = window.innerWidth * 0.8;
    // Opened from a link, once the list has loaded.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen({
      destination,
      from: { top: window.innerHeight * 0.25, left: (window.innerWidth - width) / 2, width, height: 340 },
      fromCard: true,
    });
  }, [all]);

  const goTo = (index: number) => {
    const card = carousel.current?.querySelectorAll<HTMLElement>(".es-shop-card")[index];
    if (!card) return;
    const reduced = reducedMotion();
    card.scrollIntoView({ inline: "center", block: "nearest", behavior: reduced ? "instant" : "smooth" });
  };

  const findTarget = useCallback(() => {
    const scopeRoot = root.current;
    if (!open || !scopeRoot) return null;
    const slug = CSS.escape(open.destination.slug);
    const flag = scopeRoot.querySelector(`.es-shop-row[data-slug="${slug}"] .es-shop-flag`);
    return open.fromCard ? (scopeRoot.querySelector(`.es-shop-card[data-slug="${slug}"]`) ?? flag) : flag;
  }, [open]);

  return (
    <section ref={root} className="es-shop" data-app-only="block" data-app-shop="" hidden>
      <div className="es-shop-top">
        <p className="es-shop-brand" role="heading" aria-level={1}>
          <AppLogoMark idPrefix="head" />
          <AppWordmark />
        </p>
        <Link className="es-shop-avatar" href={href("/portal/profile")} prefetch={false} aria-label={t("appTabs.account")}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
          </svg>
        </Link>
      </div>

      <button
        ref={pill}
        type="button"
        className="es-shop-pill"
        aria-haspopup="dialog"
        disabled={load.state !== "ready"}
        onClick={(event) => setSearch(boxOf(event.currentTarget))}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <span className="es-shop-pill-text">
          <b>{t("appSimple.searchTitle")}</b>
          <small>{t("appStore.searchHint")}</small>
        </span>
        <span className="es-shop-go" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      </button>

      <div className="es-shop-chips" role="group" aria-label={t("appShop.scopeLabel")}>
        {APP_SHOP_SCOPES.map((id) => (
          <button
            key={id}
            type="button"
            className="es-shop-chip"
            aria-pressed={scope === id}
            onClick={() => {
              setScope(id);
              setSlide(0);
              setRows(FIRST_ROWS);
            }}
          >
            {t(`appShop.${id}`)}
          </button>
        ))}
      </div>

      {load.state === "loading" ? (
        <div className="es-shop-skeleton" role="status">
          <span className="visually-hidden">{t("appShop.loading")}</span>
          <i aria-hidden="true" />
          <i aria-hidden="true" />
          <i aria-hidden="true" />
        </div>
      ) : null}
      {load.state === "error" ? (
        <div className="es-shop-note" role="alert">
          <p>{t("appShop.error")}</p>
          <button
            type="button"
            className="es-shop-retry"
            onClick={() => {
              setLoad({ state: "loading" });
              setAttempt((value) => value + 1);
            }}
          >
            {t("appShop.retry")}
          </button>
        </div>
      ) : null}

      {cards.length > 0 ? (
        <>
          <div ref={carousel} className="es-shop-cards" key={scope}>
            {cards.map((destination, index) => (
              <StoreCard
                key={destination.slug}
                destination={destination}
                index={index}
                liked={liked.has(destination.slug)}
                price={fromPrice(destination, prices, locale)}
                onOpen={openPlan}
              />
            ))}
          </div>
          {cards.length > 1 ? (
            <div className="es-shop-dots">
              {cards.map((destination, index) => (
                <button
                  key={destination.slug}
                  type="button"
                  aria-label={t("appStore.slide", { number: index + 1, total: cards.length })}
                  aria-current={index === slide ? "true" : undefined}
                  onClick={() => goTo(index)}
                />
              ))}
            </div>
          ) : null}
          <h2 className="es-shop-heading es-shop-rise">{t("appStore.allPlans")}</h2>
          <div className="es-shop-rise">
            {inGroups(shown.slice(0, rows)).map((group) => (
              <ul key={group[0].slug} className="es-shop-rows">
                {group.map((destination) => (
                  <StoreRow
                    key={destination.slug}
                    destination={destination}
                    liked={liked.has(destination.slug)}
                    prices={prices}
                    onOpen={openPlan}
                  />
                ))}
              </ul>
            ))}
          </div>
        </>
      ) : null}

      {intro ? <AppIntro store={() => root.current} onDone={() => setIntro(false)} /> : null}
      {search ? (
        <AppSearchPanel
          destinations={all}
          prices={prices}
          from={search}
          findPill={() => pill.current}
          onPick={(destination, flag) => setOpen({ destination, from: flag, fromCard: false })}
          onClosed={() => setSearch(null)}
        />
      ) : null}
      {open ? (
        <AppPlanPage
          key={open.destination.slug}
          destination={open.destination}
          from={open.from}
          fromCard={open.fromCard}
          prices={prices}
          liked={liked.has(open.destination.slug)}
          findTarget={findTarget}
          onClosed={() => setOpen(null)}
        />
      ) : null}
    </section>
  );
}
