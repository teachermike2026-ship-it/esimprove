"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Checkout, CheckoutElement, WhopElements } from "@whop/elements-react";
import { loadWhop } from "@whop/elements";
import { usePageTheme } from "@/components/theme-toggle";

/** Whop Elements UI languages; anything else (for example Arabic) uses English. */
const WHOP_LOCALES = new Set(["en", "es", "fr"]);

/**
 * Whop's frame is see-through, so its text must suit our card: light text on
 * the dark card, dark text on the white one. Otherwise the price is invisible.
 */
const WHOP_APPEARANCE = {
  light: { theme: { appearance: "light", accentColor: "green", grayColor: "sage" } },
  dark: { theme: { appearance: "dark", accentColor: "green", grayColor: "slate" } },
} as const;

/**
 * Quiet retries inside one tap: a slow or dropped first response from Whop
 * usually succeeds on the next attempt (the SDK re-injects its own script).
 */
const LOAD_ATTEMPTS = 3;
const LOAD_RETRY_DELAY_MS = [400, 1200];
/** A tap that has not drawn the form by then returns to the button. */
const OPEN_TIMEOUT_MS = 20_000;

type WhopLoader = ReturnType<typeof loadWhop>;
type Phase = "idle" | "opening" | "open";

/** Preloads Whop's script; a rejection is recorded, never surfaced as an error screen. */
function preload(onFailed: () => void): WhopLoader {
  const loader = loadWhop();
  loader.then(undefined, onFailed);
  return loader;
}

/**
 * Whop's payment form embedded inside ESIMPROVE's own checkout page, for the
 * checkout configuration the server created for this order. The customer
 * never leaves esimprove.com: card details, Apple Pay and Google Pay are
 * entered in Whop's secure frame on this page, and there is no link to a
 * whop.com page.
 *
 * Whop's script starts loading in the background as soon as the page mounts,
 * but the form is only drawn when the customer taps "Continue to pay", so the
 * first tap opens it straight away. If loading genuinely fails, the button
 * stays the same and the next tap retries; there is no error screen.
 *
 * The configuration carries the server-side price and order references;
 * nothing here can change what is charged. Completion in the browser is never
 * treated as payment: Whop then sends the customer to `returnUrl` (our own
 * success page), which only shows the status our signature-verified webhook
 * recorded.
 */
export function WhopEmbeddedCheckout({
  checkoutConfigurationId,
  environment,
  returnUrl,
  locale,
  labels,
}: {
  checkoutConfigurationId: string;
  environment: "sandbox" | "production";
  returnUrl: string;
  locale: string;
  labels: { continueToPay: string; loading: string; blockedHint: string; sandboxNotice: string };
}) {
  const whopLocale = (WHOP_LOCALES.has(locale) ? locale : "en") as "en" | "es" | "fr";
  const theme = usePageTheme();
  const [phase, setPhase] = useState<Phase>("idle");
  // The loader handed to <WhopElements>; null until the customer taps.
  const [elements, setElements] = useState<WhopLoader | null>(null);
  // Remounts Whop's components on every tap so a failed attempt starts clean.
  const [attemptKey, setAttemptKey] = useState(0);
  const [showHint, setShowHint] = useState(false);

  const loader = useRef<WhopLoader | null>(null);
  const needsRetry = useRef(false);
  const attempts = useRef(1);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const openTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const markFailed = useCallback(() => {
    needsRetry.current = true;
  }, []);

  // Start fetching Whop's script in the background as soon as the page mounts.
  useEffect(() => {
    loader.current = preload(markFailed);
    return () => {
      clearTimeout(retryTimer.current);
      clearTimeout(openTimer.current);
    };
  }, [markFailed]);

  /** Back to the button: same label, still enabled, next tap retries. */
  const giveUp = useCallback(() => {
    clearTimeout(retryTimer.current);
    clearTimeout(openTimer.current);
    needsRetry.current = true;
    setElements(null);
    setPhase("idle");
    setShowHint(true);
  }, []);

  const open = useCallback(() => {
    if (phase !== "idle") return;
    let next = loader.current;
    if (!next || needsRetry.current) {
      // `retry()` re-injects Whop's script after a failed load.
      const previous = next as (WhopLoader & { retry?: () => WhopLoader }) | null;
      needsRetry.current = false;
      next = typeof previous?.retry === "function" ? previous.retry() : loadWhop();
      next.then(undefined, markFailed);
      loader.current = next;
    }
    attempts.current = 1;
    setShowHint(false);
    setPhase("opening");
    setElements(next);
    setAttemptKey((key) => key + 1);
    clearTimeout(openTimer.current);
    openTimer.current = setTimeout(giveUp, OPEN_TIMEOUT_MS);
  }, [phase, giveUp, markFailed]);

  const onLoadError = useCallback(
    (_error: unknown, retry?: () => void) => {
      if (typeof retry === "function" && attempts.current < LOAD_ATTEMPTS) {
        const delay = LOAD_RETRY_DELAY_MS[attempts.current - 1] ?? 1200;
        attempts.current += 1;
        retryTimer.current = setTimeout(retry, delay);
        return;
      }
      giveUp();
    },
    [giveUp],
  );

  const onReady = useCallback(() => {
    clearTimeout(openTimer.current);
    setPhase("open");
  }, []);

  const opening = phase === "opening";

  return (
    <div className="whop-embed">
      {environment === "sandbox" ? <p className="badge badge-demo whop-embed-sandbox">{labels.sandboxNotice}</p> : null}

      {phase !== "open" ? (
        <button
          type="button"
          className="button button-wide whop-continue-button"
          onClick={open}
          disabled={opening}
          aria-busy={opening}
          data-analytics-continue-to-pay
        >
          {opening ? <span className="whop-embed-spinner whop-continue-spinner" aria-hidden="true" /> : null}
          {labels.continueToPay}
          {opening ? <span className="visually-hidden">{labels.loading}</span> : null}
        </button>
      ) : null}

      {showHint && phase === "idle" ? <p className="muted small whop-continue-hint">{labels.blockedHint}</p> : null}

      {elements ? (
        <WhopElements
          key={attemptKey}
          elements={elements}
          environment={environment}
          locale={whopLocale}
          // ESIMPROVE look, in the same light or dark theme as the page.
          appearance={WHOP_APPEARANCE[theme]}
          // No Whop advertising pixel on our checkout (no ad tracking
          // without consent). Payment processing is unaffected.
          skipPixel
          onLoadError={onLoadError}
        >
          <Checkout checkoutConfiguration={checkoutConfigurationId} returnUrl={returnUrl}>
            {/* onReady fires once Whop's form is drawn inside our page. */}
            <CheckoutElement onReady={onReady} />
          </Checkout>
        </WhopElements>
      ) : null}
    </div>
  );
}
