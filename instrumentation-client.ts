import type * as SentrySdk from "@sentry/nextjs";
import { buildSentryOptions, sentryTracesSampleRate } from "./lib/observability/sentry-options";
import { SENTRY_TUNNEL_PATH } from "./lib/observability/sentry-tunnel";

/**
 * Browser-side Sentry initialization.
 *
 * `NEXT_PUBLIC_*` values are read statically so Next.js can inline them into the
 * client bundle. Without a DSN the SDK is not even downloaded and no network
 * request is made. Envelopes go to a fixed same-origin path (`/sentry-tunnel`)
 * served by `serveTunnelIntegration()` on a Node server and by
 * `app/sentry-tunnel/route.ts` on serverless hosts. No extra CSP connect-src
 * host is needed, and ad-blockers are less likely to drop events.
 *
 * The SDK is one of the largest scripts of the site, so it is loaded after the
 * page has finished loading: on a phone it used to delay every first tap.
 * Errors that happen before that are kept and reported once it is ready (an
 * error also makes it load at once).
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim() || undefined;
const environment =
  process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT?.trim() ||
  process.env.NODE_ENV?.trim() ||
  "production";

/** Errors kept until the SDK is ready; more than this says nothing new. */
const MAX_EARLY_ERRORS = 10;

type RouterTransition = typeof SentrySdk.captureRouterTransitionStart;

let sdk: typeof SentrySdk | null = null;
let loading: Promise<void> | null = null;
const earlyErrors: unknown[] = [];

function keepError(error: unknown): void {
  if (error && earlyErrors.length < MAX_EARLY_ERRORS) earlyErrors.push(error);
  void loadSentry();
}
const onEarlyError = (event: ErrorEvent) => keepError(event.error);
const onEarlyRejection = (event: PromiseRejectionEvent) => keepError(event.reason);

function loadSentry(): Promise<void> {
  loading ??= import("@sentry/nextjs")
    .then((module) => {
      module.init({
        ...buildSentryOptions({
          dsn,
          environment,
          tracesSampleRate: sentryTracesSampleRate(
            process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
            environment,
          ),
        }),
        tunnel: SENTRY_TUNNEL_PATH,
      });
      // From here the SDK's own listeners report errors.
      window.removeEventListener("error", onEarlyError);
      window.removeEventListener("unhandledrejection", onEarlyRejection);
      sdk = module;
      for (const error of earlyErrors.splice(0)) module.captureException(error);
    })
    .catch(() => {
      // Offline or blocked: error reporting must never break the page.
    });
  return loading;
}

if (dsn) {
  window.addEventListener("error", onEarlyError);
  window.addEventListener("unhandledrejection", onEarlyRejection);
  const whenIdle = () => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(() => void loadSentry(), { timeout: 5000 });
    } else {
      window.setTimeout(() => void loadSentry(), 2500);
    }
  };
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
}

export const onRouterTransitionStart: RouterTransition = (...args) => sdk?.captureRouterTransitionStart(...args);
