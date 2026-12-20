"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { DestinationFlags, HeartButton, HeartShape } from "@/components/app-shop/store-parts";
import { isAndroidAppSession } from "@/components/android-app-context";
import { CountryFlag } from "@/components/country-flag";
import { useI18n } from "@/components/i18n-provider";
import { APP_CHECK_EVENT } from "@/lib/android-app";
import { useLikes } from "@/lib/app-likes";
import { appDaysPhrase } from "@/lib/app-plan-line";
import { planDataText, plansPhrase } from "@/lib/app-shop-view";
import type { AppShopDestination } from "@/lib/app-shop-types";
import { loadShop, storedShop } from "@/lib/app-shop-data";
import { appStoreUrl } from "@/lib/app-store-link";
import { reducedMotion, startPlan } from "@/lib/app-store-view";

/** One eSIM as the server sends it to the screen (dates as ISO text). */
export interface AppEsimView {
  id: string;
  planName: string;
  data: string;
  countryCode: string | null;
  installed: boolean;
  daysLeft: number | null;
  used: number | null;
  validUntil: string | null;
}

const RING = 2 * Math.PI * 52;

function UsageRing({ used, daysLeft, label }: { used: number; daysLeft: number; label: string }) {
  const fill = useRef<SVGCircleElement>(null);
  // Draws from empty to the time left, like the demo's data ring.
  useLayoutEffect(() => {
    const circle = fill.current;
    if (!circle) return;
    circle.style.strokeDashoffset = String(RING);
    const frame = requestAnimationFrame(() => {
      circle.style.strokeDashoffset = String(RING * used);
    });
    return () => cancelAnimationFrame(frame);
  }, [used]);
  return (
    <div className="es-app-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--app-gl)" strokeWidth="11" />
        <circle
          ref={fill}
          className="es-app-ring-fill"
          cx="60"
          cy="60"
          r="52"
          fill="none"
          stroke="var(--app-g)"
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={RING}
          strokeDashoffset={RING * used}
        />
      </svg>
      <span>
        <b dir="ltr">{daysLeft}</b>
        {label}
      </span>
    </div>
  );
}

/**
 * Android app only: My eSIMs. "Active" lists the signed-in customer's real
 * eSIMs (from the server); "Liked plans" lists the destinations hearted in
 * the Store, kept on this phone. Buying from here opens the plan in the Store,
 * where Google Play's purchase sheet is allowed.
 */
export function AppMyEsims({ signedIn, esims }: { signedIn: boolean; esims: AppEsimView[] }) {
  const { t, href, locale } = useI18n();
  const likes = useLikes();
  const [tab, setTab] = useState<0 | 1>(0);
  const [all, setAll] = useState<AppShopDestination[] | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const [leaving, setLeaving] = useState<{ slug: string; at: number } | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "liked") {
      // Opened from a link to the Liked plans.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTab(1);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let started = false;
    const start = () => {
      if (started || !isAndroidAppSession()) return;
      started = true;
      const before = storedShop(locale);
      if (before) setAll(before);
      void loadShop(locale)
        .then((destinations) => {
          if (!cancelled) setAll(destinations);
        })
        .catch(() => {
          if (!cancelled && !before) setAll([]);
        });
    };
    start();
    window.addEventListener(APP_CHECK_EVENT, start);
    return () => {
      cancelled = true;
      window.removeEventListener(APP_CHECK_EVENT, start);
    };
  }, [locale]);

  // A row whose heart was just taken off stays in its place while it slides away.
  const slugs = useMemo(() => {
    if (!leaving || likes.includes(leaving.slug)) return likes;
    return [...likes.slice(0, leaving.at), leaving.slug, ...likes.slice(leaving.at)];
  }, [likes, leaving]);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => {
      const row = list.current?.children[leaving.at];
      const gap = row instanceof HTMLElement ? row.offsetHeight + 10 : 0;
      flushSync(() => setLeaving(null));
      // The rows below glide up into the free place (a movement only, no new layout per frame).
      if (gap === 0 || reducedMotion()) return;
      for (const below of [...(list.current?.children ?? [])].slice(leaving.at)) {
        below.animate([{ transform: `translateY(${gap}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.2,.9,.25,1)" });
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [leaving]);
  const liked = useMemo(() => {
    if (!all) return [];
    const bySlug = new Map(all.map((destination) => [destination.slug, destination]));
    return slugs.flatMap((slug) => bySlug.get(slug) ?? []);
  }, [all, slugs]);

  return (
    <div className="es-app-esims">
      <h1 className="es-app-title es-app-rise">{t("appStore.esimsTitle")}</h1>
      <div className="es-app-seg es-app-rise" role="tablist" style={{ "--d": 1, "--es-seg": tab } as CSSProperties}>
        <span className="es-app-seg-pill" aria-hidden="true" />
        <button type="button" role="tab" aria-selected={tab === 0} onClick={() => setTab(0)}>
          {t("appStore.active")}
        </button>
        <button type="button" role="tab" aria-selected={tab === 1} onClick={() => setTab(1)}>
          {t("appStore.liked")}
          {likes.length ? ` (${likes.length})` : ""}
        </button>
      </div>

      {tab === 0 ? (
        <div role="tabpanel" key="active">
          {!signedIn ? (
            <div className="es-app-esim es-app-empty es-app-rise" style={{ "--d": 2 } as CSSProperties}>
              <b>{t("appStore.signInTitle")}</b>
              <p>{t("appStore.signInHint")}</p>
              <Link className="es-app-small-button" href={href("/login?next=/my-esims")} prefetch={false}>
                {t("appStore.signIn")}
              </Link>
            </div>
          ) : esims.length === 0 ? (
            <div className="es-app-esim es-app-empty es-app-rise" style={{ "--d": 2 } as CSSProperties}>
              <b>{t("appStore.noEsims")}</b>
              <p>{t("appStore.noEsimsHint")}</p>
              <Link className="es-app-small-button" href={appStoreUrl(href("/"))} prefetch={false}>
                {t("appStore.browse")}
              </Link>
            </div>
          ) : (
            esims.map((esim, index) => (
              <article key={esim.id} className="es-app-esim es-app-rise" style={{ "--d": index + 2 } as CSSProperties}>
                <div className="es-app-esim-head">
                  <span className="es-app-flag">{esim.countryCode ? <CountryFlag code={esim.countryCode} small /> : null}</span>
                  <div>
                    <b>{esim.planName}</b>
                    <small dir="auto">{esim.data}</small>
                  </div>
                  <span className="es-app-live">
                    {esim.installed ? <i aria-hidden="true" /> : null}
                    {esim.installed ? t("appStore.live") : t("appStore.toInstall")}
                  </span>
                </div>
                <div className="es-app-use">
                  {esim.daysLeft !== null && esim.used !== null ? (
                    <UsageRing used={esim.used} daysLeft={esim.daysLeft} label={t("appStore.daysLeft")} />
                  ) : null}
                  <p>
                    {esim.validUntil ? <b>{t("appStore.validUntil", { date: esim.validUntil })}</b> : null}
                    {esim.installed ? null : t("appStore.installHint")}
                    <br />
                    <Link className="es-app-small-button" href={href(`/portal/esims/${esim.id}`)} prefetch={false}>
                      {t("appStore.open")}
                    </Link>
                  </p>
                </div>
              </article>
            ))
          )}
        </div>
      ) : (
        <div role="tabpanel" key="liked">
          {slugs.length === 0 ? (
            <div className="es-app-empty es-app-rise">
              <HeartShape filled />
              <b>{t("appStore.emptyLiked")}</b>
              <p>{t("appStore.emptyLikedHint")}</p>
              <Link className="es-app-small-button" href={appStoreUrl(href("/"))} prefetch={false}>
                {t("appStore.browse")}
              </Link>
            </div>
          ) : (
            <ul ref={list} className="es-app-liked">
              {liked.map((destination, index) => {
                const plan = startPlan(destination);
                return (
                  <li
                    key={destination.slug}
                    className={`es-app-row es-app-rise${leaving?.slug === destination.slug ? " is-gone" : ""}`}
                    style={{ "--d": index + 2 } as CSSProperties}
                  >
                    <span className="es-app-flag">
                      <DestinationFlags destination={destination} />
                    </span>
                    <Link className="es-app-row-name" href={appStoreUrl(href(`/?open=${encodeURIComponent(destination.slug)}`))} prefetch={false}>
                      <b>{destination.name}</b>
                      <small>
                        {plan ? `${planDataText(t, plan)} · ${appDaysPhrase(t, plan.days)}` : plansPhrase(t, destination.planCount)}
                      </small>
                    </Link>
                    <HeartButton
                      slug={destination.slug}
                      name={destination.name}
                      liked
                      onChange={(on) => {
                        // The heart was already taken off; let the row slide away first.
                        if (!on) setLeaving({ slug: destination.slug, at: slugs.indexOf(destination.slug) });
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
