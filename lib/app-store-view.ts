/**
 * Android app Store screen (components/app-shop/): card colours, prices that
 * count up, and small motion helpers. Pure or browser-only; no server data.
 */
import type { AppShopDestination, AppShopPlan } from "@/lib/app-shop-types";
import type { PlayPrices } from "@/lib/app-shop-view";
import { localeIntl, type Locale } from "@/lib/i18n/config";
import { formatMoney } from "@/lib/money";
import { cheapestPlayPrice, formatPlayPrice } from "@/lib/play-billing/client-prices";

/** Sky (top, bottom) and hills (back, front) of a card picture, from the app demo. */
export const CARD_PALETTES = [
  ["#ffe5ec", "#ffaec2", "#f08aa7", "#d9668a"],
  ["#e2f8ea", "#93e2b4", "#3fbf7a", "#1f9a5a"],
  ["#fff2d2", "#ffc56e", "#f0a04b", "#d9782e"],
  ["#e5edff", "#aac1ff", "#7b96ea", "#5a74cf"],
  ["#fff1e4", "#ffc9a3", "#ef9b6d", "#d27548"],
  ["#e0f7f5", "#90dcd5", "#3fb8ad", "#22968c"],
  ["#eef1f4", "#c6cdd8", "#9aa5b5", "#7a8597"],
  ["#e4f7ec", "#a8e6ff", "#4fc28a", "#2e9fd0"],
] as const;

/** The same colours for a destination every time. */
export function cardPalette(slug: string): (typeof CARD_PALETTES)[number] {
  let hash = 0;
  for (const char of slug) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return CARD_PALETTES[hash % CARD_PALETTES.length]!;
}

/** A price as a number plus how to write any amount in its currency, so it can count up. */
export interface CountingPrice {
  value: number;
  format: (value: number) => string;
}

function dollars(cents: number, locale: Locale): CountingPrice {
  return { value: cents / 100, format: (amount) => formatMoney(Math.max(0, Math.round(amount * 100)), "USD", localeIntl(locale)) };
}

export function planPrice(plan: AppShopPlan, prices: PlayPrices, locale: Locale): CountingPrice | null {
  if (plan.playUsd !== undefined) return dollars(plan.playUsd, locale);
  if (plan.productId) {
    const price = prices.get(plan.productId);
    const value = price ? Number(price.value) : Number.NaN;
    if (!price || !Number.isFinite(value)) return null;
    return { value, format: (amount) => formatPlayPrice({ currency: price.currency, value: Math.max(0, amount).toFixed(2) }, locale) };
  }
  if (plan.priceMinor === undefined) return null;
  return {
    value: plan.priceMinor / 100,
    format: (amount) => formatMoney(Math.max(0, Math.round(amount * 100)), plan.currency, localeIntl(locale)),
  };
}

/** The lowest price on a destination, for "from $x". */
export function fromPrice(destination: AppShopDestination, prices: PlayPrices, locale: Locale): CountingPrice | null {
  const usd = destination.plans.flatMap((plan) => plan.playUsd ?? []);
  if (usd.length > 0) return dollars(Math.min(...usd), locale);
  const google = cheapestPlayPrice(destination.plans.flatMap((plan) => (plan.productId && prices.get(plan.productId)) || []));
  if (google) {
    const value = Number(google.value);
    if (Number.isFinite(value)) {
      return { value, format: (amount) => formatPlayPrice({ currency: google.currency, value: Math.max(0, amount).toFixed(2) }, locale) };
    }
  }
  const website = destination.plans.filter((plan) => plan.priceMinor !== undefined);
  if (website.length === 0) return null;
  return planPrice(website.reduce((best, plan) => (plan.priceMinor! < best.priceMinor! ? plan : best)), prices, locale);
}

/** The plan a row and a plan page start on: the Popular one (closest to 5 GB), else the first. */
export function startPlan(destination: AppShopDestination): AppShopPlan | null {
  return destination.plans.find((plan) => plan.popular) ?? destination.plans[0] ?? null;
}

export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Counts a number up (or down) on screen, easing out, like the demo. */
export function countUp(
  element: HTMLElement | null,
  from: number,
  to: number,
  duration: number,
  format: (value: number) => string,
): void {
  if (!element) return;
  if (reducedMotion() || duration <= 0) {
    element.textContent = format(to);
    return;
  }
  const start = performance.now();
  const step = (now: number) => {
    // The first frame can be stamped a moment before `start`: never go below the first value.
    const k = Math.min(1, Math.max(0, (now - start) / duration));
    const eased = 1 - (1 - k) ** 3;
    element.textContent = format(from + (to - from) * eased);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Position of an element inside the viewport, for the grow and shrink movements. */
export function boxOf(element: Element): { top: number; left: number; width: number; height: number } {
  const rect = element.getBoundingClientRect();
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}

/** Small coloured dots that fly out of a heart, like the demo. */
export function heartBurst(button: HTMLElement): void {
  if (reducedMotion()) return;
  const colours = ["#ff4d6d", "#ffb703", "var(--app-g)", "#ff8fab"];
  for (let k = 0; k < 8; k += 1) {
    const dot = document.createElement("i");
    dot.className = "es-shop-dot-fly";
    dot.style.background = colours[k % 4]!;
    button.append(dot);
    const angle = (k * Math.PI) / 4;
    const distance = 26 + (k % 2) * 8;
    dot.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        {
          transform: `translate(${(Math.cos(angle) * distance).toFixed(1)}px,${(Math.sin(angle) * distance).toFixed(1)}px) scale(0)`,
          opacity: 0,
        },
      ],
      { duration: 600, easing: "cubic-bezier(.2,.8,.3,1)" },
    ).onfinish = () => dot.remove();
  }
}

/** Marks the app as showing a full-screen layer (plan page, search, opening): the tab bar steps aside. */
export function setAppOverlay(on: boolean): void {
  if (on) document.documentElement.setAttribute("data-app-overlay", "");
  else document.documentElement.removeAttribute("data-app-overlay");
}
