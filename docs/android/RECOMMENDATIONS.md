# Recommendations not implemented on this branch

These are larger or riskier than the `android-app` branch should carry, or they depend on an
owner decision or on PR #5 (storefront overhaul). They are ordered by impact. Nothing here
changes prices, payment behaviour or business logic unless the owner decides so.

## 1. Hide purchase UI inside the app (done on 2026-12-09)

Implemented for `website_only` (and the prepared `whop_only`) without a server-side cookie;
see [PAYMENTS_OPEN_QUESTION.md](PAYMENTS_OPEN_QUESTION.md) § "What `website_only` does today".
It relies on stable hooks (`.es-cart`, `form[data-analytics-cart-add]`, `/cart` and
`/checkout` hrefs) plus a few `data-app-purchase-ui` / `data-app-usdt-ui` attributes. After PR #5
merges, re-run `tests/android-app-purchase-mode.test.tsx`: it fails if those hooks disappear.

## 2. Logical CSS properties for Arabic RTL (P2, after PR #5)

`app/globals.css` uses about 120 physical `left/right` margins, paddings and offsets,
against 46 `[dir="rtl"]` overrides. PR #5 already converts much of the storefront to
logical properties (`margin-inline-start`, `inset-inline-end`). Finish the conversion on top
of PR #5, then check `/ar` pages at 360 px: header menu panel, cart, checkout steps,
activation card and portal tables.

## 3. Tap targets beyond the primary controls (P2)

`app/touch.css` enlarges buttons, header icons and menu items on touch screens. These
remaining small targets need a design pass, best done after PR #5: explorer tab pills,
`.es-app-cta`, footer link lists, breadcrumb links, the language switcher items and table
action links in the portal.

## 4. One-tap eSIM install links (P2, verify first)

Apple documents a universal link that opens eSIM installation from an activation string.
Android may support a similar flow on some devices. Neither was verified against official
documentation for the devices Esimprove's customers use, so nothing was added. If Google's
and Apple's current documentation confirm them, add an "Install on this phone" button next
to the copy buttons on the activation card, with the manual values kept as a fallback.

## 5. Offline-aware UI with `useOffline` (P3, experimental)

Next.js 16 has an experimental `experimental.useOffline` flag and a `useOffline()` hook,
which retry failed navigations and server actions when the connection returns (see
`node_modules/next/dist/docs/01-app/02-guides/offline-support.md`). The feature is marked
experimental, and server-action retries would also apply to checkout actions, so enabling
it needs a payment-flow review first. The service worker's offline page covers the
cold-start case without that risk.

## 6. Lighthouse and real-device checks in CI (P3)

Add a CI job that builds, starts the app and runs Lighthouse (performance, accessibility,
best practices) on `/`, a destination page and `/delete-account` at a mobile viewport. Fail
on regressions instead of absolute scores. Lighthouse 12 has no PWA category, so keep
`tests/android-app.test.ts` as the installability guard.

## 7. Smaller video for the home page (P3, PR #5)

PR #5 adds an 18 MB 4K video. Mobile users in the app pay for that data. Provide a 720p or
1080p encode (under about 3 MB), and keep `preload="none"` with a poster image.

## 8. Push notifications for order status (P3, product decision)

The Android project is generated with notifications **off**, so the app requests no
`POST_NOTIFICATIONS` permission and adds no Data safety entries. Order-ready notifications
would need web push, consent UX, a VAPID key, storage of push subscriptions and Data safety
updates.

## Service worker rollback (operations note)

If the service worker ever misbehaves:

1. Build with `NEXT_PUBLIC_SERVICE_WORKER=off`. Pages then unregister the worker and delete
   its `esimprove-*` caches on the next visit.
2. For an emergency where pages cannot load at all, replace `public/sw.js` with a worker
   that deletes caches and calls `self.registration.unregister()`. Browsers re-check
   `/sw.js` on navigation because it is served `no-store` and registered with
   `updateViaCache: "none"`.
