"use client";

import Link from "next/link";
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { PlanSheet } from "@/components/app-shop/plan-sheet";
import { isAndroidAppSession } from "@/components/android-app-context";
import { CountryFlag } from "@/components/country-flag";
import { ArrowRight, GlobeIcon, SearchIcon } from "@/components/icons";
import { useI18n } from "@/components/i18n-provider";
import { APP_CHECK_EVENT } from "@/lib/android-app";
import { appDaysPhrase } from "@/lib/app-plan-line";
import { fromPriceText, ltr, planDataText, planPriceText, plansPhrase, searchShop, type PlayPrices } from "@/lib/app-shop-view";
import { APP_SHOP_SCOPES, type AppShopDestination, type AppShopPlan, type AppShopScope } from "@/lib/app-shop-types";
import { fetchPlayPrices, playPricesAvailable } from "@/lib/play-billing/client-prices";

/** Length of the open/close movement; keep in step with --shop-grow in app/android-app-shop.css. */
const GROW_MS = 500;
/** Destinations whose Google Play prices are asked for together (up to 4 plans each, 20 products per request). */
const PRICE_CHUNK = 5;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function RoundFlag({ destination }: { destination: AppShopDestination }) {
  if (destination.flags.length === 0) {
    return (
      <span className="es-shop-flag es-shop-flag-globe" aria-hidden="true">
        <GlobeIcon />
      </span>
    );
  }
  return (
    <span className={`es-shop-flag${destination.flags.length > 1 ? " es-shop-flag-pair" : ""}`} aria-hidden="true">
      {destination.flags.map((code) => (
        <CountryFlag key={code} code={code} />
      ))}
    </span>
  );
}

interface CardProps {
  destination: AppShopDestination;
  open: boolean;
  closing: boolean;
  prices: PlayPrices;
  onToggle: (slug: string, header: HTMLElement) => void;
  onPlan: (destination: AppShopDestination, plan: AppShopPlan) => void;
}

/** With 200 countries on the screen, only the cards that really change render again. */
function sameCard(before: CardProps, after: CardProps): boolean {
  return (
    before.destination === after.destination &&
    before.open === after.open &&
    before.closing === after.closing &&
    before.onToggle === after.onToggle &&
    before.onPlan === after.onPlan &&
    (before.prices === after.prices ||
      after.destination.plans.every(
        (plan) => !plan.productId || before.prices.get(plan.productId) === after.prices.get(plan.productId),
      ))
  );
}

const DestinationCard = memo(function DestinationCard({
  destination,
  open,
  closing,
  prices,
  onToggle,
  onPlan,
}: CardProps) {
  const { t, href, locale } = useI18n();
  const panelId = useId();
  const from = fromPriceText(destination, prices, locale);
  const networks =
    destination.networks.join(", ") + (destination.moreNetworks > 0 ? ` +${destination.moreNetworks}` : "");
  return (
    <li className="es-shop-card" data-open={open ? "" : undefined}>
      <h2 className="es-shop-card-title">
        <button
          type="button"
          className="es-shop-card-head"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={(event) => onToggle(destination.slug, event.currentTarget)}
        >
          <RoundFlag destination={destination} />
          <span className="es-shop-card-text">
            <span className="es-shop-card-name">{destination.name}</span>
            {from ? (
              <span className="es-shop-card-price">{t("appHome.fromPrice", { price: ltr(from) })}</span>
            ) : null}
            <span className="es-shop-card-meta">
              {plansPhrase(t, destination.planCount)}
              {networks ? (
                <>
                  {" · "}
                  <bdi>{networks}</bdi>
                </>
              ) : null}
            </span>
          </span>
          <span className="es-shop-arrow" aria-hidden="true">
            <ArrowRight />
          </span>
        </button>
      </h2>
      <div className="es-shop-panel" id={panelId} inert={!open}>
        <div className="es-shop-panel-clip">
          {open || closing ? (
            <div className="es-shop-panel-body">
              <ul className="es-shop-tags">
                {destination.speed ? <li dir="ltr">{destination.speed}</li> : null}
                <li>{t("appShop.instantQr")}</li>
                {destination.hotspot ? <li>{t("appShop.hotspot")}</li> : null}
              </ul>
              <ul className="es-shop-plans">
                {destination.plans.map((plan, index) => {
                  const price = planPriceText(plan, prices, locale);
                  return (
                    <li key={plan.slug} style={{ "--i": index } as CSSProperties}>
                      <button type="button" className="es-shop-plan" onClick={() => onPlan(destination, plan)}>
                        {plan.popular ? <span className="es-shop-badge">{t("appShop.popular")}</span> : null}
                        <span className="es-shop-plan-data">{planDataText(t, plan)}</span>
                        <span className="es-shop-plan-days">{appDaysPhrase(t, plan.days)}</span>
                        {price ? (
                          <span className="es-shop-plan-price">
                            <bdi dir="ltr">{price}</bdi>
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <Link className="es-shop-all" href={href(`/destinations/${destination.slug}`)} prefetch={false}>
                {t("appShop.seeAll")} <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}, sameCard);

type Load = { state: "loading" } | { state: "error" } | { state: "ready"; destinations: AppShopDestination[] };

/**
 * Android app only: the Shop tab. Rendered with `hidden` on the home page and
 * shown in app tabs (app/android-app-shop.css), where it replaces the website
 * home. Its data loads only inside the app, so the website is unchanged.
 */
export function AppShop() {
  const { t, locale } = useI18n();
  const searchId = useId();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [scope, setScope] = useState<AppShopScope>("countries");
  const [typed, setTyped] = useState("");
  const query = useDeferredValue(typed).trim();
  const [open, setOpen] = useState<string | null>(null);
  const [closing, setClosing] = useState<string | null>(null);
  const [prices, setPrices] = useState<PlayPrices>(() => new Map());
  const [sheet, setSheet] = useState<{ destination: AppShopDestination; plan: AppShopPlan } | null>(null);
  const anchor = useRef<{ header: HTMLElement; top: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let started = false;
    const start = () => {
      if (started || !isAndroidAppSession()) return;
      started = true;
      void (async () => {
        try {
          const response = await fetch(`/api/app-shop?lang=${locale}`, { credentials: "omit" });
          if (!response.ok) throw new Error("unavailable");
          const data = (await response.json()) as { destinations: AppShopDestination[] };
          if (!cancelled) setLoad({ state: "ready", destinations: data.destinations });
        } catch {
          if (!cancelled) setLoad({ state: "error" });
        }
      })();
    };
    start();
    // The app can also be recognised a moment later (Google Play checkout check).
    window.addEventListener(APP_CHECK_EVENT, start);
    return () => {
      cancelled = true;
      window.removeEventListener(APP_CHECK_EVENT, start);
    };
  }, [locale, attempt]);

  const shown = useMemo(() => {
    if (load.state !== "ready") return [];
    if (query) return searchShop(load.destinations, query);
    return load.destinations.filter((destination) => destination.scope === scope);
  }, [load, query, scope]);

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
          setPrices((current) =>
            [...found.keys()].every((id) => current.has(id)) ? current : new Map([...current, ...found]),
          );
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

  const openNow = useRef<string | null>(null);
  useLayoutEffect(() => {
    openNow.current = open;
  }, [open]);
  const toggle = useCallback((slug: string, header: HTMLElement) => {
    anchor.current = { header, top: header.getBoundingClientRect().top };
    setClosing(openNow.current);
    setOpen(openNow.current === slug ? null : slug);
  }, []);
  const choose = useCallback(
    (destination: AppShopDestination, plan: AppShopPlan) => setSheet({ destination, plan }),
    [],
  );

  // While a card above shrinks, keep the tapped card under the finger; then bring all of it into view.
  useLayoutEffect(() => {
    const held = anchor.current;
    if (!held) return;
    const reduced = prefersReducedMotion();
    const until = performance.now() + (reduced ? 0 : GROW_MS + 40);
    let frame = 0;
    const step = () => {
      const moved = held.header.getBoundingClientRect().top - held.top;
      if (Math.abs(moved) >= 1) window.scrollBy({ top: moved, behavior: "instant" });
      if (performance.now() < until) {
        frame = requestAnimationFrame(step);
        return;
      }
      anchor.current = null;
      setClosing(null);
      if (open) {
        held.header
          .closest("li")
          ?.scrollIntoView({ block: "nearest", behavior: reduced ? "instant" : "smooth" });
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const collapse = () => {
    setOpen(null);
    setClosing(null);
  };

  return (
    <section className="es-shop" data-app-only="block" data-app-shop="" hidden>
      <p className="es-shop-title" role="heading" aria-level={1}>
        {t("appSimple.searchTitle")}
      </p>
      <form
        className="es-shop-search"
        role="search"
        onSubmit={(event) => {
          // The list is already filtered: only put the keyboard away.
          event.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <label className="visually-hidden" htmlFor={searchId}>
          {t("appSimple.searchTitle")}
        </label>
        <SearchIcon aria-hidden="true" />
        <input
          id={searchId}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={t("appSimple.searchPlaceholder")}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            collapse();
          }}
        />
        {typed ? (
          <button type="button" className="es-shop-clear" aria-label={t("appShop.searchClear")} onClick={() => setTyped("")}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M7 7l10 10M17 7 7 17" />
            </svg>
          </button>
        ) : null}
      </form>

      <div className="es-shop-scopes" role="group" aria-label={t("appShop.scopeLabel")}>
        {APP_SHOP_SCOPES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={!query && scope === id}
            onClick={() => {
              setTyped("");
              setScope(id);
              collapse();
            }}
          >
            {t(`appShop.${id}`)}
          </button>
        ))}
      </div>

      {load.state === "loading" ? (
        <div className="es-shop-skeleton" role="status">
          <span className="visually-hidden">{t("appShop.loading")}</span>
          {Array.from({ length: 6 }, (_, index) => (
            <i key={index} aria-hidden="true" />
          ))}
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
      {load.state === "ready" && query && shown.length === 0 ? (
        <p className="es-shop-note" role="status">
          {t("appShop.noResults", { query })}
        </p>
      ) : null}
      {shown.length > 0 ? (
        <ul className="es-shop-list">
          {shown.map((destination) => (
            <DestinationCard
              key={destination.slug}
              destination={destination}
              open={open === destination.slug}
              closing={closing === destination.slug}
              prices={prices}
              onToggle={toggle}
              onPlan={choose}
            />
          ))}
        </ul>
      ) : null}

      {sheet ? (
        <PlanSheet
          plan={sheet.plan}
          name={sheet.destination.name}
          flag={<RoundFlag destination={sheet.destination} />}
          data={planDataText(t, sheet.plan)}
          price={planPriceText(sheet.plan, prices, locale)}
          onClosed={() => setSheet(null)}
        />
      ) : null}
    </section>
  );
}
