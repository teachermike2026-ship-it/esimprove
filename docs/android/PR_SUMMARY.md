# Pull request summary: Android app (`android-app` → `main`)

Plain-language summary of every changed file (121 files, 19 commits), so the owner can review
before merging. Nothing here enables purchases inside the Android app, adds Play Billing, or
changes prices.

## Read this first: things flagged for review

| Area | What changes | Who sees it |
|---|---|---|
| **HTTP headers** | `next.config.ts` adds response headers for `/sw.js` only: `Cache-Control: no-cache, no-store, must-revalidate` and the JavaScript content type. No other header changes. | Everyone (only on the `/sw.js` file) |
| **CSP** | **No CSP change.** The new inline Android boot script carries the existing per-request nonce, and it is only output when `ANDROID_APP_PURCHASE_MODE` is set to something other than the default. `proxy.ts` (CSP) is not touched. | n/a |
| **Access control** | No auth, session, role or order-access code changed. New **public** routes: `/delete-account` (information page, no form, no personal data), `/.well-known/assetlinks.json` (returns `[]`), `/manifest.webmanifest`, `/offline.html`, `/sw.js`. `/privacy/request?type=deletion` only preselects the request type; the existing request flow and its email verification are unchanged. | Everyone |
| **Payment code** | `app/checkout/layout.tsx` and the new `app/cart/layout.tsx` wrap pages in `AppPurchaseGate` **only when** the Android mode is set; with the default (`in_app`, variable not set) they render exactly as before. `components/checkout-form.tsx` and `app/plans/[slug]/page.tsx` get marker attributes only (`data-app-usdt-ui`, `data-app-purchase-ui`), no logic change. **Whop code (`components/whop-embedded-checkout.tsx`) and USDT code are unchanged.** | Normal visitors: no change |
| **Service worker** | A service worker is now registered for every visitor on production builds. It caches only static assets and `/offline.html`, never HTML pages, `/api/*`, auth, RSC data or images. Kill switch: build with `NEXT_PUBLIC_SERVICE_WORKER=off`. | Everyone |

## 1. Website changes visible to normal visitors

These come from the earlier Android-readiness commits (PWA, Play account-deletion rule, mobile
fixes). They are **not** behind the Android switch, so normal visitors will notice them:

- `app/touch.css` (new, imported in `app/layout.tsx`): on **touch screens only**
  (`pointer: coarse`), buttons are at least 48 px tall and header icons 44 px. Desktop is unchanged.
- `components/close-menus-on-navigate.tsx` (new, in `site-chrome.tsx`): open header menus now close
  after navigating to another page.
- `app/global-error.tsx` (new): a branded "something went wrong" page when the root layout itself
  crashes, instead of Next.js's blank default.
- `app/layout.tsx`: adds a `viewport` export (`width=device-width`, `theme-color #ffffff`). This sets
  the browser status-bar colour on Android Chrome.
- `components/service-worker-registrar.tsx` + `public/sw.js` (new): see the table above. Offline
  navigations show `/offline.html`.
- `app/manifest.ts` + `public/icons/*` (new): web app manifest at `/manifest.webmanifest`
  (makes "Add to home screen" possible). No portrait lock.
- `app/delete-account/page.tsx` (new): public page explaining how to delete an account and what is
  kept for legal reasons (required by Google Play). Links to the existing privacy request form.
- `app/portal/profile/page.tsx`: signed-in customers see a new "Delete my account" card with links
  to the deletion request and the information page.
- `app/privacy/request/page.tsx`, `components/privacy-request-form.tsx`, `lib/account-deletion.ts`:
  `?type=deletion` preselects "Deletion" in the existing form. Also fixes a crash when `?type=`
  was parsed on the server.
- `components/activation-card.tsx`, `lib/esim-lpa.ts`: the eSIM card in My eSIMs now also shows the
  SM-DP+ address and activation code separately, each with a copy button (needed when installing
  on the same phone). The full LPA string and its copy button are unchanged.
- `app/api/assetlinks/route.ts` + rewrite in `next.config.ts`: `/.well-known/assetlinks.json`
  returns `[]` until the Play App Signing fingerprint is added in `lib/android-app.ts`.

## 2. Android-only behaviour (only when `ANDROID_APP_PURCHASE_MODE=website_only`)

With the variable **not set** (default `in_app`), none of this runs and the site is unchanged.

- `lib/android-app.ts`: reads the mode (`in_app`, `website_only`, `whop_only`), decides which paths
  are blocked (`/cart`, `/checkout`, `/checkout/pay/*`, `/checkout/crypto/*`, with `/es` `/fr` `/ar`
  prefixes; `/checkout/success` is never blocked), builds the boot script and the assetlinks list.
- `app/layout.tsx`: outputs the boot script (with the CSP nonce) only when the mode is not `in_app`.
  The script marks a tab as the app when it was opened with `?source=android-app` or from the
  Android app's referrer, remembers that **in this tab only** (sessionStorage, no cookie), and sets
  `data-android-app` / `data-app-purchase` on `<html>` before the first paint.
- `app/android-app.css`: in app tabs only, hides the cart icon, cart and checkout links,
  "add to cart" forms, payment rows, USDT mentions and guarded checkout content.
- `components/android-app-context.tsx`: `AppPurchaseGate` (shows a neutral "purchases are not
  available in the app" notice on blocked paths, linking only to My eSIMs and Find order),
  `AppPurchaseNotice`, `AndroidAppDetector`, and `AppHub` (shortcut tiles on the home page in app
  tabs: My eSIMs, Find order, Install guide, Compatibility, Support, Delete account).
- `app/cart/layout.tsx` (new), `app/checkout/layout.tsx`: use the gate (see table above).
- `components/site-chrome.tsx`: renders the detector and the hub (both render nothing in normal tabs).
- Marker attributes only: `app/page.tsx`, `app/plans/[slug]/page.tsx`, `components/checkout-form.tsx`.
- `lib/i18n/dictionaries/en-android.ts`, `{es,fr,ar}/android.ts`, the three `index.ts` files and
  `en.ts`: the notice and hub texts in 4 languages. The wording is neutral: it never says where or
  how to pay.
- `whop_only` mode exists but is **not enabled** anywhere (card and Google Pay only, USDT hidden).

## 3. New files: Android project and tests

- `android/` (Bubblewrap 1.28.1 Trusted Web Activity project for `com.esimprove.app`): Gradle
  files, manifest, Java launcher classes, icons, splash, shortcuts (they open
  `?source=android-app` URLs), `twa-manifest.json`, `manifest-checksum.txt`, `README.md`.
  No keystore, password, APK or AAB is committed; `.gitignore` blocks them.
- `.gitattributes`: keeps `gradlew` LF and `gradlew.bat` CRLF.
- `.gitignore`: adds keystores, `keystore.properties`, Android build folders, `*.apk`, `*.aab`, `*.idsig`.
- Tests (new files only; no existing test was edited):
  `tests/android-app-purchase-mode.test.tsx` (32 tests: modes, blocked paths in 4 locales, gate,
  boot script in a sandbox, layouts, notice wording, CSS scoping),
  `tests/android-app.test.ts` (23 tests: manifest, assetlinks, TWA project, no secrets or builds in
  the repository), `tests/service-worker-behaviour.test.ts` (runs `sw.js` in a sandbox and checks
  it never caches pages, APIs or auth).

## 4. Docs (no effect on the site)

`docs/android/`: `AUDIT.md`, `BUILD_REPORT.md` (status of everything, deploy checklist),
`PAYMENTS_OPEN_QUESTION.md`, `RECOMMENDATIONS.md`, `PLAY_CONSOLE_CHECKLIST.md`, `POST_UPLOAD.md`,
this file, and `PLAY_LISTING/` (descriptions in 4 languages, Data safety draft, content rating and
forms notes, tester message, 512 px icon, 1024×500 feature graphic, 6 screenshots from the local
demo server).
