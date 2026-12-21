"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { addToCartAction } from "@/app/actions/cart";
import { isAndroidAppSession } from "@/components/android-app-context";
import { CountryFlag } from "@/components/country-flag";
import { GlobeIcon } from "@/components/icons";
import { useI18n } from "@/components/i18n-provider";
import { PLAY_BILLING_METHOD, postVerify } from "@/components/play-billing-buy";
import { toggleLike } from "@/lib/app-likes";
import type { AppShopDestination, AppShopPlan } from "@/lib/app-shop-types";
import { cardPalette, heartBurst } from "@/lib/app-store-view";
import { PLAY_BILLING_ATTRIBUTE } from "@/lib/android-app";

/**
 * The original Esimprove mark (public/brand/esimprove-mark.svg) drawn inline,
 * so its two strokes can draw themselves in the opening.
 */
export function AppLogoMark({ idPrefix }: { idPrefix: string }) {
  return (
    <svg className="es-shop-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${idPrefix}g`} x1="0" y1="12" x2="0" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2dbb5f" />
          <stop offset=".46" stopColor="#25b66a" />
          <stop offset=".64" stopColor="#1f74ee" />
          <stop offset="1" stopColor="#1a64f0" />
        </linearGradient>
        <linearGradient id={`${idPrefix}w`} x1="12" y1="0" x2="56" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#26b766" />
          <stop offset=".42" stopColor="#86d5b2" />
          <stop offset=".7" stopColor="#3fbf74" />
          <stop offset="1" stopColor="#2dbb5f" />
        </linearGradient>
      </defs>
      <path
        className="es-shop-mark-ring"
        pathLength={100}
        d="M43.6 19.6A19 19 0 1 0 48.6 44.4"
        fill="none"
        stroke={`url(#${idPrefix}g)`}
        strokeWidth="8.6"
        strokeLinecap="round"
      />
      <path
        className="es-shop-mark-wave"
        pathLength={100}
        d="M14.6 37.2C22 31.4 29.4 38.6 37.4 32.8 43.2 28.6 47.6 21 52.6 14.6"
        fill="none"
        stroke={`url(#${idPrefix}w)`}
        strokeWidth="8.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** "Esimprove" in the website's own two colours; letter by letter in the opening. */
export function AppWordmark({ letters = false }: { letters?: boolean }) {
  const word = "Esimprove";
  return (
    <span className="es-shop-word" dir="ltr">
      {letters
        ? [...word].map((char, index) => (
            <span
              key={index}
              className={`es-shop-letter${index >= 4 ? " es-shop-word-end" : ""}`}
              style={{ "--i": index } as CSSProperties}
            >
              {char}
            </span>
          ))
        : (
          <>
            Esim<span className="es-shop-word-end">prove</span>
          </>
        )}
    </span>
  );
}

/** Flag of a destination: the country, two covered countries of a region, or a globe. */
export function DestinationFlags({ destination, eager }: { destination: Pick<AppShopDestination, "flags">; eager?: boolean }) {
  if (destination.flags.length === 0) return <GlobeIcon aria-hidden="true" />;
  return (
    <>
      {destination.flags.slice(0, 2).map((code) => (
        <CountryFlag key={code} code={code} eager={eager} small />
      ))}
    </>
  );
}

/** The demo's card picture: soft sky, sun, clouds, two hills and a tilted flag card. */
export function CardArt({ destination, eager }: { destination: Pick<AppShopDestination, "slug" | "flags">; eager?: boolean }) {
  const [skyTop, skyBottom, hillBack, hillFront] = cardPalette(destination.slug);
  return (
    <div className="es-shop-art" style={{ background: `linear-gradient(${skyTop}, ${skyBottom})` }} aria-hidden="true">
      <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" focusable="false">
        <circle cx="300" cy="150" r="78" fill="#fff" opacity=".55" />
        <circle cx="300" cy="150" r="50" fill="#fff" opacity=".6" />
        <ellipse cx="110" cy="70" rx="60" ry="14" fill="#fff" opacity=".5" />
        <ellipse cx="330" cy="260" rx="46" ry="10" fill="#fff" opacity=".45" />
        <path d="M0 330C80 290 150 312 220 340S340 300 400 315V500H0Z" fill={hillBack} opacity=".85" />
        <path d="M0 395C110 352 210 420 400 372V500H0Z" fill={hillFront} />
      </svg>
      <span className={`es-shop-art-flag${destination.flags.length > 1 ? " es-shop-art-flag-pair" : ""}`}>
        <DestinationFlags destination={destination} eager={eager} />
      </span>
    </div>
  );
}

const HEART_PATH = "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z";

export function HeartShape({ filled }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={HEART_PATH} strokeLinejoin="round" fill={filled ? "currentColor" : undefined} />
    </svg>
  );
}

/** Heart: pops, sends out dots and saves the destination under My eSIMs, Liked plans. */
export function HeartButton({
  slug,
  name,
  liked,
  className = "",
  onChange,
}: {
  slug: string;
  name: string;
  liked: boolean;
  className?: string;
  onChange?: (on: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`es-shop-heart ${className}`}
      aria-pressed={liked}
      aria-label={t("appStore.like", { name })}
      data-on={liked ? "" : undefined}
      onClick={(event) => {
        event.stopPropagation();
        const on = toggleLike(slug);
        if (on) {
          heartBurst(event.currentTarget);
          try {
            navigator.vibrate?.(12);
          } catch {
            // No vibration on this phone.
          }
        }
        onChange?.(on);
      }}
    >
      <HeartShape />
    </button>
  );
}

type BuyView = "idle" | "load" | "done";

function playReady(): boolean {
  const w = window as Window & { getDigitalGoodsService?: unknown };
  return (
    isAndroidAppSession() &&
    document.documentElement.getAttribute(PLAY_BILLING_ATTRIBUTE) === "play" &&
    typeof w.getDigitalGoodsService === "function" &&
    typeof window.PaymentRequest === "function"
  );
}

/**
 * The demo's Buy button: it shrinks into a circle, spins while Google Play
 * (or the website's checkout) works, then shows a check. Buying is real:
 * - a plan with a Google Play product opens Google Play's own purchase sheet,
 *   verified on the server, then the order page with the QR code opens;
 * - where the app sells through the website, it goes to that checkout;
 * - otherwise it opens the plan's page.
 * A purchase that is closed or waits for Google returns the button to Buy
 * and passes Google's message to `onNote`.
 */
export function BuyButton({
  plan,
  label,
  big = false,
  onNote,
  onDone,
}: {
  plan: AppShopPlan | null;
  label: string;
  big?: boolean;
  onNote?: (text: string) => void;
  onDone?: () => void;
}) {
  const { t, href } = useI18n();
  const [view, setView] = useState<BuyView>("idle");
  const form = useRef<HTMLFormElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const buy = async () => {
    if (!plan || view !== "idle") return;
    setView("load");
    try {
      navigator.vibrate?.(10);
    } catch {
      // No vibration on this phone.
    }
    if (plan.productId && playReady()) {
      let response: PaymentResponse;
      try {
        const request = new PaymentRequest([{ supportedMethods: PLAY_BILLING_METHOD, data: { sku: plan.productId } }], {
          total: { label: "Total", amount: { currency: "USD", value: "0" } },
        });
        response = await request.show();
      } catch {
        if (alive.current) setView("idle");
        onNote?.(t("playBilling.cancelled"));
        return;
      }
      const token = (response.details as { purchaseToken?: unknown } | null)?.purchaseToken;
      if (typeof token !== "string") {
        await response.complete("fail").catch(() => undefined);
        if (alive.current) setView("idle");
        onNote?.(t("playBilling.error"));
        return;
      }
      const result = await postVerify(plan.productId, token);
      await response.complete(result.ok && result.status !== "cancelled" ? "success" : "fail").catch(() => undefined);
      if (result.ok && (result.status === "delivered" || result.status === "processing") && result.orderNumber && result.accessToken) {
        if (alive.current) setView("done");
        onDone?.();
        const query = new URLSearchParams({ order: result.orderNumber, token: result.accessToken });
        window.setTimeout(() => window.location.assign(href(`/checkout/success?${query.toString()}`)), 900);
        return;
      }
      if (alive.current) setView("idle");
      const key =
        result.ok && result.status === "pending"
          ? "playBilling.pending"
          : result.ok && result.status === "cancelled"
            ? "playBilling.cancelled"
            : result.ok && result.status === "review"
              ? "playBilling.review"
              : "playBilling.error";
      onNote?.(t(key));
      return;
    }
    if (plan.priceMinor !== undefined && form.current) {
      form.current.requestSubmit();
      return;
    }
    window.location.assign(href(`/plans/${plan.slug}`));
  };

  return (
    <>
      <button
        type="button"
        className={`es-shop-buy${big ? " es-shop-buy-big" : ""}`}
        data-view={view === "idle" ? undefined : view}
        aria-busy={view === "load" ? true : undefined}
        disabled={!plan}
        onClick={(event) => {
          event.stopPropagation();
          void buy();
        }}
      >
        <span className="es-shop-buy-label">{label}</span>
        <svg className="es-shop-buy-ring" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="#fff" strokeWidth="2.6" strokeDasharray="38 100" strokeLinecap="round" />
        </svg>
        <svg className="es-shop-buy-check" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {plan && plan.priceMinor !== undefined && !plan.productId ? (
        <form ref={form} action={addToCartAction} data-analytics-cart-add hidden>
          <input type="hidden" name="planId" value={plan.id} />
          <input type="hidden" name="quantity" value="1" />
          <input type="hidden" name="checkout" value="1" />
        </form>
      ) : null}
    </>
  );
}

/** A small round glass button (back, heart) on the plan page. */
export function GlassButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="es-shop-glass-button" aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}
