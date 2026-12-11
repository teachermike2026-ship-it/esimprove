# ESIMPROVE Android (TWA): build report

Status labels: **completed and verified**, **completed but unverified**, **blocked**.
Nothing was pushed, merged or deployed. No production, Netlify, DNS, database or secret was
touched; no `.env` file was read; no real payment, supplier or email call was made.

# Update 2026-12-11: version 1.1.0 (versionCode 3): Google Play Billing (off by default)

Same package `esimprove.app`, same upload key. Built on the PR #8 branch, so one merge ships both.
Nothing merged, deployed, uploaded or configured in Netlify or Play Console.

**Everything new is off** until `ANDROID_APP_PURCHASE_MODE=play_billing` is set. With any other value
the website, the app and the new endpoint behave as before (the endpoint answers 404). Normal browsers
never see any of it: the Play button and purchase recovery only run in a tab the app opened.

## What was added

- **Android**: `twa-manifest.json` `features.playBilling.enabled = true`; `com.android.vending.BILLING`
  permission; `com.google.androidbrowserhelper:billing:1.2.0`; Play Billing `PaymentActivity` and
  `PaymentService`; `DigitalGoodsRequestHandler` in `DelegationService`, which is now always enabled
  (the Digital Goods API reaches the app through it; notifications stay off). versionCode 3, versionName 1.1.0.
- **Every plan is mapped** (`lib/play-billing/products.ts`): product ID = plan slug with `-` replaced by
  `_` (plan `esim-fr-3-30` = product `esim_fr_3_30`). Plans added later by the catalogue sync are mapped
  automatically. Exceptions go in the two lists in that file. Product IDs are permanent in Play: never
  change the rule once products exist.
- **App**: every plan page shows a "Buy with Google Play" box with Google's own price (Digital Goods
  API) and buys through the Payment Request API. If the product does not exist or is inactive in Play,
  the box says the plan can't be bought in the app on this device. Cart, checkout, Whop, USDT and card
  forms stay hidden in the app as in website_only; `/cart` in the app says plans are bought on each
  plan page. No other payment method is mentioned.
- **Server**: `POST /api/play-billing/verify` (`app/api/play-billing/verify/route.ts`, `lib/play-billing/`)
  checks the token with the Google Play Developer API, creates the order, marks it paid only when Google
  says *purchased*, delivers through the existing outbox/supplier flow, then acknowledges and consumes
  the purchase **after the eSIM is delivered**. The scheduled `/api/jobs/run` is the backstop.
- **Owner tools**: `npm run play:csv` (bulk-import CSV for every plan for sale) and `npm run play:check`
  (lists what differs between the site and Play). See "Keeping the site and Play in step" below.

## Every customer situation

| Situation | What happens |
| --- | --- |
| Purchased | Verified with Google, order paid, eSIM delivered by the existing flow, then acknowledged and consumed. The customer lands on the order page. |
| Same token sent twice, or at the same time | One order, one payment, one delivery (unique token; the paid step is claimed once). |
| Repeat purchase of the same plan | Each purchase has its own token and its own order and eSIM; consuming after delivery lets the customer buy the plan again. |
| Logged out | Guest order with a private order link (same as website guest checkout); the order page shows the link to keep. Signed-in buyers get the order on their account. |
| Pending (for example cash at a shop) | Order recorded, nothing delivered. `/api/jobs/run` re-checks it and delivers once Google says purchased. The app shows "payment pending". |
| Cancelled | Nothing delivered; a pending order is cancelled. |
| Paid, not yet delivered | Order page shows progress. The jobs run retries delivery and acknowledges when delivered. After 48 hours undelivered, the admin gets an alert (Google refunds unacknowledged purchases at 72 hours). |
| Delivery fails | Not acknowledged, so Google refunds automatically after 3 days; the existing fulfillment alert goes to the admin. |
| Refund or chargeback | Read from Google's voided purchases list by `/api/jobs/run`: payment and order marked refunded, admin alerted (an already delivered eSIM is not cancelled automatically). A refund recorded before delivery stops delivery (fulfillment only runs for paid orders). |
| App closed or connection lost after paying | When the app opens again, every unfinished Google purchase is sent for verification and the customer gets a link to the order. |
| Plan archived on the site after the purchase | Order recorded and held for review, not delivered, admin alerted (auto refund at 3 days unless handled). |
| Test purchase (license tester) | Held for review and not delivered unless `PLAY_BILLING_ALLOW_TEST_PURCHASES=true` (a delivered test purchase uses real supplier balance). |

## Products in Play Console

**Checked on 2026-12-11:** Play Console has replaced "In-app products" with **One-time products**, and
the new page has **no CSV import**. Products are therefore created with `npm run play:sync`, which uses
the Play Developer API (`monetization.onetimeproducts`) with the same service account:

- one product per plan for sale, product ID from the plan slug (`esim-fr-3-30` -> `esim_fr_3_30`);
- one purchase option `buy`, **legacy compatible** (needed by the app's billing library and by the
  purchase check on the server), available in every country;
- price: the website price in USD (plus `--markup`), converted by Google for each country with its
  own price converter, the same as "Set prices" in Play Console;
- activated after it is saved. Safe to run again: only missing, re-priced or renamed products are sent.

Google keeps a service fee on each sale; use `--markup` if Play prices should cover it.
`docs/android/play-billing/play-products-snapshot-2026-12-11.csv` (3,435 plans on the live site that
day, old import format) is kept as a reference list only.

## Setup steps for the owner

1. **Check the policy first.** Make sure Google Play accepts in-app sales of eSIM data plans for your
   app (Play Console Help, Payments policy, or Play support). This was not verified.
2. **Payments profile.** Play Console > Setup > Payments profile: a merchant payments profile must be
   linked before you can sell in-app products. Note its default currency.
3. **Service account.** In Google Cloud Console: enable the "Google Play Android Developer API",
   create a service account, create a **JSON key** for it and download it. Keep it private; never put
   it in the repository. In Play Console > Users and permissions > Invite new users: enter the service
   account's email, add the app esimprove.app, grant "View app information", "View financial data"
   and "Manage orders and subscriptions", and send the invite (can take up to 24 hours to work).
4. **Open PowerShell in the project folder** and set, for this window only:
   `$env:DATABASE_URL = '<your production database URL>'` and
   `$env:GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = Get-Content -Raw '<path to the JSON key>'`.
   The scripts only read plans (no database change) and read the key from the variable; nothing is
   saved or printed. Close the window when finished.
5. **See what would change (dry run, changes nothing):** `npm run play:sync`
   It prints how many products it would create, re-price, activate, and the first 20.
6. **Try a small batch:** `npm run play:sync -- --apply --limit 20`, then look at a few of them in
   Play Console > Monetise with Play > One-time products.
7. **Create the rest:** `npm run play:sync -- --apply` (add `--markup 15` if Play prices should cover
   Google's fee). It works in batches of 100 with pauses and retries; if anything fails it lists the
   product IDs, and running the same command again finishes them.
8. **Check for differences** at any time: `npm run play:check` (exit code 1 when something differs).
   To also switch off products whose plan is no longer for sale:
   `npm run play:sync -- --apply --deactivate-unlisted`. Run sync again whenever prices or the
   catalogue change.
9. **Netlify environment variables** (Site configuration > Environment variables), set by you:
   - `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`: the whole content of the JSON key file (mark it secret).
   - `PLAY_BILLING_ALLOW_TEST_PURCHASES`: `true` only while testers test; remove it afterwards.
   - `ANDROID_APP_PURCHASE_MODE`: change from `website_only` to `play_billing` only when ready to sell.
10. **License testers.** Play Console > Settings > License testing: add the testers' Google accounts.
11. **Sign 1.1.0.** In PowerShell run `& 'E:\android-dev\release\1.1.0-vc3\sign-1.1.0.ps1'` and type
   the two passwords when jarsigner asks. Upload `esimprove-1.1.0-vc3-signed.aab` to the Closed testing
   (Alpha) track and send the release for review.
12. **Merge and deploy** this pull request yourself (it already contains PR #8), then set the variables
    from step 9. The scheduled `/api/jobs/run` must keep running (it acknowledges, re-checks pending
    purchases, warns about late deliveries and records refunds).
13. **Test** with a license tester on 1.1.0: open a plan, check Google's price shows, buy, land on the
    order page with the eSIM; buy the same plan again; buy while logged out; close the app during a
    purchase and reopen it. In admin the order shows "Google Play purchase verified" and then
    "acknowledged and consumed".
14. When testing is done, remove `PLAY_BILLING_ALLOW_TEST_PURCHASES`.

## Verified / not verified

- Verified with tests and fakes (no call to Google, the supplier or any payment provider): mapping for
  every slug, verification, one delivery per token (also concurrently), repeat purchases, guest and
  signed-in orders, pending, cancelled, paid-but-late with the 48-hour alert and later acknowledgement,
  delivery failure without acknowledgement, archived plan held, test purchases held, refunds from the
  voided list, unknown or mismatched tokens rejected, route off unless play_billing, cross-site calls
  refused, CSV format and escaping, price markup and exchange rate, the difference report, Play strings
  in four languages, Android manifest and Gradle changes. Gradle build of 1.1.0: BUILD SUCCESSFUL;
  bundletool shows `esimprove.app`, versionCode 3, versionName 1.1.0, BILLING permission,
  PaymentActivity, PaymentService and an enabled DelegationService.
- `play:sync` (2026-12-11): request shapes follow Google's published reference for
  `monetization.onetimeproducts` (batchUpdate, list, purchaseOptions:batchUpdateStates,
  pricing:convertRegionPrices) and are covered by tests with a fake Google; **not yet run against
  Google**. Run the dry run and `--limit 20` first.
- **Not verified**: a real purchase on a device; Google's real API answers with your service account;
  that Play Console's import still accepts this CSV format for your account (Google is moving in-app
  products to "one-time products"); the Play limit on the number of products; that `play:check` reads
  your products (it uses the in-app products list API); Digital Goods API availability in testers'
  Chrome versions; Play policy acceptance; Play review of 1.1.0. The bundle is unsigned until you sign it.

# Update 2026-12-11: version 1.0.1 (versionCode 2): splash, icons, app wording

Same package `esimprove.app`, same upload key. Nothing merged, deployed or uploaded to Play.

## Android: splash screen and icons — completed; on-device look unverified

Cause of the old "light square on a dark background": the app theme was
`Theme.Translucent.NoTitleBar` with no `windowSplashScreen*` attributes, so Android 12+ drew its
default system splash (dark in dark mode) with the adaptive launcher icon, whose white layer showed
as a light square/circle, before Chrome's own white splash appeared.

- `AndroidManifest.xml`: application theme is now `@style/LauncherTheme`.
- `res/values/styles.xml` (new): `LauncherTheme`, same parent as before (no change below Android 12).
- `res/values-v31/styles.xml` (new): splash background `@color/backgroundColor` (#FFFFFF), splash
  icon `@drawable/splash_icon`, white status and navigation bars with dark icons.
- `drawable-*/splash_icon.png` (new): transparent logo for the Android 12+ splash (288dp canvas,
  logo inside the 192dp circle).
- `drawable-*/splash.png`: regenerated transparent and centred (was an opaque white 1200px square);
  Chrome's TWA splash draws it on the white `backgroundColor`.
- Adaptive icon (`mipmap-anydpi-v26/ic_launcher.xml`): white `ic_launcher_background` colour + new
  transparent `ic_launcher_foreground` (logo inside the 66dp safe zone) + monochrome layer for
  themed icons. The unused `ic_maskable.png` files were removed. Legacy `ic_launcher.png`
  (Android 7.x only) unchanged.
- Theme, status bar, navigation bar, TWA `themeColor`/`navigationColor`/`backgroundColor`: all #FFFFFF.
- Version: `build.gradle` versionCode 2 / versionName 1.0.1; `twa-manifest.json` updated to match and
  `manifest-checksum.txt` recomputed (SHA-1 of the LF manifest) so Bubblewrap stays consistent.
- Before/after picture: `docs/android/images/splash-before-after-1.0.1.png`. It is a **simulation
  rendered from the old and new image files**, not a screenshot from a phone.

Build: `gradlew bundleRelease assembleDebug` with JDK 17 — BUILD SUCCESSFUL. bundletool on the
bundle: package `esimprove.app`, versionCode 2, versionName 1.0.1, `LauncherTheme` with the v31
splash values present. Signing: by the owner in their own terminal with `jarsigner` (passwords typed
by the owner, never seen or stored). Output kept outside the repo in `E:\android-dev\release\1.0.1-vc2\`.

Unverified: how the splash and icon look on a real device (needs 1.0.1 installed from the testing
track); Play acceptance of the release.

## Website, app mode only — completed and verified by tests

- Home page in the app: the "Your eSIMs" hub is removed; the page starts with the normal hero.
  Browser visitors: no change (the hub never rendered for them).
- Neutral wording in the app (`components/app-text.tsx` + rules in `app/android-app.css` scoped to
  `html[data-app-purchase="website_only"]`). Both texts are in the HTML; browsers show the original,
  the app shows the neutral variant, swapped by CSS before first paint. JSON-LD keeps the originals.
  Strings in en/es/fr/ar (`appText.*` in the android dictionaries).
- Lines hidden in the app (`data-app-purchase-ui`): "guest checkout" on the register page, the
  "Simple, transparent checkout" card on the about page, "How do I buy an eSIM?" in the legal FAQ.
- Compatibility disclaimer box: one column on phone width with more padding, in both modes.

Tests: two checks in `tests/android-app-purchase-mode.test.tsx` updated because the hub was removed
(key-count threshold 17 → 6; the non-hiding CSS rule must now be app-scoped instead of `.app-hub`).
New `tests/android-app-wording.test.tsx`. Full suite 698 passed / 21 skipped; one file
(`phase4-analytics`) timed out under load and passed 21/21 when rerun alone. `tsc` and `eslint` clean.

# Update 2026-12-09: consumption-only app, store materials

## A. What changed and why

**Goal:** a free, consumption-only app for a Play closed test. Inside the app nothing can be
bought; the website in a normal browser is unchanged.

| File | Change | Why |
|---|---|---|
| `lib/android-app.ts` | Mode `whop_only` added (prepared, not enabled); `isAppBlockedPath`, `appGateView`, `androidAppBootScript` | One tested source of truth for what is blocked in each mode |
| `app/layout.tsx` | Renders the boot script (with the CSP nonce) only when the mode is not `in_app`; imports `app/android-app.css` | Marks an app tab before first paint, so purchase UI never flashes |
| `app/android-app.css` (new) | Hiding rules, all scoped to `html[data-app-purchase=…]`; hub styles | Normal browsers never get the attribute |
| `components/android-app-context.tsx` | Gate takes the mode; new `AppPurchaseNotice` and `AppHub` | Neutral notice; after-purchase shortcuts |
| `app/cart/layout.tsx` (new), `app/checkout/layout.tsx` | Gate around cart and checkout in restricted modes | Direct URL access shows the notice |
| `components/site-chrome.tsx` | Renders `AppHub` (renders nothing outside the app) | After-purchase experience |
| `app/plans/[slug]/page.tsx`, `app/page.tsx`, `components/checkout-form.tsx` | `data-app-purchase-ui` / `data-app-usdt-ui` attributes only | Hooks for the app-only CSS; no markup or behaviour change |
| `lib/i18n/dictionaries/{en-android,es,fr,ar}` | `appPurchase.method*`, `appHub.*` in 4 languages | All four languages |
| `android/twa-manifest.json`, `app/build.gradle`, `shortcuts.xml` | Launcher shortcuts open with `?source=android-app` | A tab opened from a shortcut is also an app tab |
| `tests/android-app-purchase-mode.test.tsx` (new) | 32 tests, mocks only | Both modes, every language, direct URLs, normal browser unchanged |
| `docs/android/*` | Payments, recommendations, Play listing, Data safety, forms, tester message, Play Console checklist, post-upload | Phases 2–5 |

Not changed: Whop and USDT code (`components/whop-embedded-checkout.tsx` is identical to
`origin/main`), prices, security headers, CSP, auth, existing tests, `public/sw.js`.

Design decisions:

- **No cookie.** A TWA shares Chrome's cookie jar, so a cookie set in the app would also block
  checkout in the user's normal Chrome tabs. The app flag is per tab (`sessionStorage`).
- **Neutral wording.** The notice says "Purchases are not available in the app" and links only
  to My eSIMs and Find an order. It does not say "purchases are made on the website": rule 3
  of the task forbids text about where or how to pay until Google answers, and that is the
  stricter of the two instructions.
- **Find an order by email and order number: not built.** The existing lookup uses the
  private access link or code plus the order number. A lookup by email + order number would be
  weaker than today's (order numbers are short and emails are guessable) and changes access
  control, which this task may not do. The safe version emails the access link to the order's
  address, which needs the email service. The hub links to the existing lookup. Owner decision.
- **Whop preload kept.** A first version stopped Whop's script from preloading inside the app;
  the existing test `whop-embedded-only.test.ts` pins "preload on mount", so the change was
  reverted rather than editing the test. Inside the app a real payment page is hidden before
  paint and replaced by the notice; Whop's form is drawn only after a tap, so it never appears.

## B. Tests and results

| Check | Result | Status |
|---|---|---|
| `npx tsc --noEmit` | no errors | completed and verified |
| `npx eslint .` | no problems | completed and verified |
| `npx vitest run` (full suite, final run) | 70 files, **776/776 pass** | completed and verified |
| `npx next build` (production) | success, no warnings | completed and verified |
| `tests/android-app-purchase-mode.test.tsx` | 32/32 pass | completed and verified |

First full run (before reverting the Whop change): 776/777 passed; the one failure was
`whop-embedded-only.test.ts` › "preloads Whop…", caused by that change, which was reverted.
After the revert, that file, the new file, `android-app.test.ts` and
`checkout-payment-preview.test.ts` pass (72/72).

The existing test `tests/android-app.test.ts` › "keeps keys and build outputs out of the
Android project" walks `android/` **on disk** and fails while git-ignored build outputs sit in
`android/app/build/`. It was not edited. The 2026-12-08 outputs were moved to
`E:\android-dev\outputs\2026-12-08-unsigned\` so the suite runs clean. Consider changing that
test to check `git ls-files` instead (owner decision; tests were not changed).

**Browser checks** on a local production build (`next start -p 3006`,
`ANDROID_APP_PURCHASE_MODE=website_only`, built-in browser pane, local demo data, a local test
account). These are **desktop-browser checks, not emulator or physical-device tests**:

| Check | Normal tab (no app flag) | App tab (`?source=android-app`) |
|---|---|---|
| Header cart icon | shown | hidden |
| Plan page "Buy plan" / "Add to cart" | shown (`display: block`) | hidden (`display: none`) |
| Plan page payment / total / charge rows | shown | hidden |
| Plan cards on `/plans` | Details + Add | Details only |
| `/cart` | the normal cart | "Purchases are not available in the app" |
| `/ar/cart` | — | Arabic notice, right-to-left |
| `/checkout/pay/<unknown id>` | 404 | 404 (no payment form) |
| Home page | unchanged | "Your eSIMs" shortcuts above the hero, EN and AR |

Not checkable locally: `/checkout?demo=1` returns 404 for everyone on this server (the demo
product is switched off there), and a real `/checkout` needs a cart and a configured payment
provider. The checkout gate is covered by unit tests, not by a browser check.

URLs on the local production build: `/manifest.webmanifest` 200
(`application/manifest+json`), `/sw.js` 200 (`application/javascript`), `/offline.html` 200,
`/delete-account` 200, `/.well-known/assetlinks.json` 200 (`application/json`, body `[]`).
**Note:** `/manifest` and `/offline` (as written in the task) return 404 by design; the real
paths are `/manifest.webmanifest` and `/offline.html`.

## C. Pull request and deploy checklist (owner; nothing was merged or deployed)

**Pull request:** `android-app` → `main` on `teachermike2026-ship-it/esimprove`.
Plain-language summary of every changed file: [`PR_SUMMARY.md`](PR_SUMMARY.md).
CI `verify` passed on the pushed branch (GitHub Actions run 48348889894, commit 795601e).

Netlify **does not build deploy previews or branch deploys** for this site: `netlify.toml` on
`main` has `ignore = "exit 0"` for both, on purpose (previews have no database or payment
config and must not get production secrets). So there is no preview link. The checks below
run on production in two stages, so the Android switch is turned on separately from the code.

### Stage 1: merge with the variable NOT set

1. In Netlify, confirm `ANDROID_APP_PURCHASE_MODE` is **not set** in any context (Site
   configuration → Environment variables). Leave it that way for now.
2. Merge the pull request. Netlify deploys production from `main`.
3. Check on https://esimprove.com, desktop and phone:
   - Each returns 200: `/manifest.webmanifest`, `/sw.js`, `/offline.html`, `/delete-account`,
     `/.well-known/assetlinks.json`. The last one shows exactly `[]`.
   - The site looks and works as before: cart icon, plan page with price, "Add to cart",
     `/cart`, `/checkout` with card and USDT choices. Do not pay; stop at the checkout page.
   - Open `https://esimprove.com/?source=android-app`: **nothing changes** (no hub tiles, cart
     still there), because the switch is off. View the page source and search for
     `esimprove_android_app`: it must **not** be found.
   - Phone only: buttons are a bit taller (48 px tap targets). Menus close after you tap a link.
   - Signed in, **My account → Profile** shows the new "Delete my account" card.
   - Optional: Chrome DevTools → Application → Service workers shows `/sw.js` activated.

### Stage 2: turn on `website_only`

1. Netlify → Site configuration → Environment variables → **Add a variable**:
   key `ANDROID_APP_PURCHASE_MODE`, value `website_only`, scope **Functions** (or All), context
   **Production**. Never `whop_only`.
2. Deploys → **Trigger deploy → Deploy site** (the value is read when pages render, but a
   new deploy makes sure every function has it).
3. Phone tests in **Chrome on Android**, before the app exists:
   1. Open a **new tab** at `https://esimprove.com/?source=android-app`. This tab now acts like
      the app tab, and stays that way for every page you open **in this tab**.
   2. Home: shortcut tiles appear (My eSIMs, Find order, Install guide, Compatibility,
      Support, Delete account). The cart icon is gone.
   3. Open a plan: price and plan details are visible; no "Add to cart" button, no payment
      row, no total, no charge note.
   4. In the address bar of the same tab, open `https://esimprove.com/cart`, then
      `https://esimprove.com/checkout`: each shows the neutral "purchases are not available in
      the app" notice with links to My eSIMs and Find order. No form, no price breakdown.
   5. Repeat 1 to 4 with `https://esimprove.com/ar/?source=android-app` (Arabic, right to left)
      and `/es/` or `/fr/`.
   6. Open a **new tab** at `https://esimprove.com` (no parameter): the normal site with the
      cart icon and "Add to cart". This proves normal visitors are unaffected.
   7. Close the app-mode tab when done. The mode lives only in that tab (no cookie).
4. After the closed test is live, repeat 2 to 5 inside the installed app (the app adds
   `?source=android-app` itself). Until the Play signing fingerprint is in `assetlinks.json`,
   the app shows a browser address bar; that is expected (`POST_UPLOAD.md`).

### Rollback

- **Switch only (fast):** delete `ANDROID_APP_PURCHASE_MODE` in Netlify (or set it to
  `in_app`) and trigger a deploy. The site and the app return to normal checkout behaviour.
- **Whole pull request:** Netlify → Deploys → pick the last production deploy before the merge
  → **Publish deploy**. Then revert the merge commit on GitHub so `main` matches.
- **Service worker only:** set `NEXT_PUBLIC_SERVICE_WORKER=off` (Production, build scope) and
  trigger a deploy. Installed workers unregister themselves and delete their caches on the next visit.

### Reminders before the Play forms

- **Reviewer account:** create a normal customer account on https://esimprove.com for Google's
  reviewers and put its email and password only into Play Console → App content → App access
  (never into the repository). `PLAY_LISTING/CONTENT_RATING_AND_FORMS.md` §3.
- **Sentry and PostHog:** in Netlify → Environment variables, check whether these **names**
  exist in Production (look at names only, never copy values anywhere):
  `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`.
  If either set is present, the Data safety form must declare crash logs / diagnostics
  (Sentry) and app interactions (PostHog); see `PLAY_LISTING/DATA_SAFETY_DRAFT.md`.

### Local verification for this pull request (2026-12-09)

Production build of the branch (`next build` OK), `next start` on localhost:3006, local PGlite
database inside the worktree. No browser was opened; checks used HTTP requests, HTML parsing
and the served scripts run in a Node sandbox. Fake crypto settings for these processes only
(documented receiving wallet from the repository, RPC `https://rpc.example.invalid`). No
provider, supplier, email or production call was made.

| Check | Result |
|---|---|
| `/manifest.webmanifest`, `/sw.js`, `/offline.html`, `/delete-account`, `/.well-known/assetlinks.json` | all 200; assetlinks body `[]`, header `X-Asset-Links-Status: unconfigured` — **verified** |
| Served boot script, normal tab | no attribute, no flag, no cookie — **verified** |
| Served boot script with `?source=android-app`, with referrer `android-app://esimprove.app/`, and on a later page in the same tab | sets `data-android-app="1"` and `data-app-purchase="website_only"`, sessionStorage flag, no cookie — **verified** |
| Compiled CSS | `html[data-app-purchase=website_only] [data-app-purchase-guard]{display:none!important}` plus cart, checkout, add-to-cart, payment-row and USDT rules — **verified** |
| Test order ES-261209-9F430E: `/checkout/crypto/<id>?token=…` | 200. Wallet address, QR code, USDT amount and "send exactly" text are all inside the guard element (streamed chunk placed into the guard), so hidden in app tabs — **verified in HTML**, not in a real browser |
| Same order: `/checkout/pay/<id>?token=…` (pending Whop-type payment) | 200, "Payment is awaiting confirmation" page inside the guard. **Whop's embedded form could not be rendered locally** (it needs Whop credentials and a call to Whop) — **not verified** |
| `/checkout?as=guest` with a test cart | card and USDT choices inside the guard — **verified in HTML** |
| Normal tab unchanged: home, plan page (EN and AR), cart, checkout (with cart, guest step), card-pay and crypto pages | visible text identical with and without the variable (only the crypto countdown clock differed); the only extra element is the invisible `<div style="display:contents">` guard — **verified in HTML** |
| App tab after React loads: guarded content replaced by the notice | unit tests only (`tests/android-app-purchase-mode.test.tsx`) — **not verified in a real browser** |

## D. Signed release AAB

> **Package name changed on 2026-12-10: `esimprove.app`** (was `com.esimprove.app`). The Play
> Console app was created as `esimprove.app` and the owner chose to keep it, so the Android project,
> `lib/android-app.ts` (assetlinks and the app referrer check), the expected values in the new
> Android tests and the docs were switched, and the AAB was rebuilt and signed with the same upload
> key. The earlier `com.esimprove.app` build is kept only as
> `E:\android-dev\release\OBSOLETE-com.esimprove.app-1.0.0-vc1\`: **do not upload it**. Sections
> of the 2026-12-08 report below still say `com.esimprove.app`; they describe that older build.

**Status: completed and verified** (built and validated; not yet uploaded or installed).

The owner created the upload keystore at `E:\android-keys\esimprove-upload.jks` (outside the
repository). The agent never saw, printed or stored its passwords: Bubblewrap 1.28.1 ran in the
owner's own Terminal tab and the owner typed both passwords there.

| File | Size (bytes) | SHA-256 of the file |
|---|---|---|
| `E:\android-dev\release\1.0.0-vc1\app-release-bundle.aab` (**upload this to Play**) | 1,235,571 | `126fc7f6541bd07542f61e5d4e501ee0e1ef27add4226591b02728cfc0f4509b` |
| `E:\android-dev\release\1.0.0-vc1\app-release-signed.apk` (sideload testing only) | 1,166,198 | `db0f1b38245c0e26b367b88eca3e0300516bb9c7e9926b2d2ea3af8800fac16c` |

Validation:

| Field | AAB (bundletool `dump manifest`) | APK (aapt2) |
|---|---|---|
| Package ID | `esimprove.app` | `esimprove.app` |
| versionCode / versionName | 1 / 1.0.0 | 1 / 1.0.0 |
| minSdk / targetSdk | 24 / 36 | 24 / 36 |
| Permissions | only `esimprove.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (AndroidX, app-private) | same |
| Signature | `jarsigner -verify`: "jar verified" | `apksigner verify`: verifies |

**Upload-key certificate SHA-256** (the same certificate signs the AAB and the APK, checked with
`keytool -printcert -jarfile` and `apksigner --print-certs`):

`75:F5:7D:A3:FF:C5:23:E4:16:91:26:DF:24:60:04:66:FE:B4:F1:BC:97:70:64:9B:90:A3:56:9A:A3:A3:BF:62`

This is the **upload key**. Play Console will show it under "Upload key certificate". It must
**never** go into `assetlinks.json`; only the Play **App signing** key's SHA-256 does
(`POST_UPLOAD.md`).

How the build was run (for next time):

- `android/manifest-checksum.txt` was added (SHA-1 of `twa-manifest.json`, computed with
  Bubblewrap's own function). Without it Bubblewrap asks to regenerate the project, which would
  overwrite the committed Gradle fixes. One run was cancelled at that prompt before anything
  was written.
- This PC sets `NoDefaultCurrentDirectoryInExePath`, so `cmd` will not run the bare
  `gradlew.bat` that Bubblewrap calls. The build script adds `android\` to `PATH` for that
  terminal session only, instead of turning the protection off.
- Bubblewrap passes the passwords to `apksigner` and `jarsigner` as command arguments (its
  own design), so they are briefly visible in the local process list while signing runs.
- The signed outputs and the Gradle build folders were moved out of the worktree to
  `E:\android-dev\release\1.0.0-vc1\`. They are git-ignored anyway (`*.aab`, `*.apk`,
  `*.idsig`, `android/app/build/`, `*.jks`); `git ls-files` shows none.

Next uploads: run `bubblewrap update --appVersionName=<x.y.z>` (raises versionCode by one),
commit `twa-manifest.json`, `app/build.gradle` and `manifest-checksum.txt`, then build again.

## E. Store materials (files only)

**Status: completed but unverified** (owner review; native-speaker review for ES/FR/AR).

- `PLAY_LISTING/LISTING_TEXT.md`: short (≤ 70 chars) and full descriptions, EN/ES/FR/AR.
- `PLAY_LISTING/graphics/play-icon-512.png` (512 × 512) and `feature-graphic-1024x500.png`
  (24-bit, no alpha), built from `public/brand/esimprove-mark.svg` by `build-store-graphics.mjs`.
- `PLAY_LISTING/screenshots/`: 6 phone screenshots from the local demo server, one Arabic RTL
  (400 × 800; see its README).
- `PLAY_LISTING/DATA_SAFETY_DRAFT.md`, `CONTENT_RATING_AND_FORMS.md`, `TESTER_MESSAGE.md`.
- `PLAY_CONSOLE_CHECKLIST.md` (click by click, with STOP points) and `POST_UPLOAD.md`.
- All Google help URLs cited in these files were opened and match their topics (2026-12-09).

## F. Play Console

**Status: owner is doing these steps.** The agent does not open a browser for Play Console.
Follow `PLAY_CONSOLE_CHECKLIST.md`; upload `E:\android-dev\release\1.0.0-vc1\app-release-bundle.aab`.

## G. What could not be verified

- Any run on an Android emulator or physical device (no WHPX, no device; see §4 below).
- The TWA itself: assetlinks is `[]` and no Play-signed build exists. **The TWA is not
  verified.**
- Production behaviour (nothing deployed; Netlify skips deploy previews by design).
- Any real browser run of this pull request: the local checks were HTTP + HTML only (see C).
- Whop's embedded card form inside an app tab (cannot render locally without Whop).
- `whop_only` in a browser (unit-tested only; not enabled).
- Whether Sentry and PostHog are enabled in production (affects Data safety).

## H. Open risks

1. Google's payments answer is still pending. Prices remain visible in the app (no buy path).
2. App detection is client-side and per tab. A link that opens in a new Chrome tab (for
   example `target="_blank"` legal links) leaves the app, and that tab is the website.
3. The storefront hooks the CSS relies on could change in PR #5; the new tests fail if they do.
4. Reviewers can only reach the live site, so App access needs a real reviewer account on
   production (`CONTENT_RATING_AND_FORMS.md` §3).
5. Play approval is not guaranteed.
6. In an app tab on a card payment page where Whop is **live**, the page is rendered hidden for
   a moment before React swaps in the notice. During that moment the Whop component starts
   downloading Whop's script in the background (no form is shown). Reaching such a page from
   the app requires a direct link, because every cart and checkout link is hidden. Closing
   this fully needs a change to the Whop component or the hydration logic: owner decision.

## I. Actions only you can do

1. Approve and run the deploy (C), including `ANDROID_APP_PURCHASE_MODE=website_only` in
   Netlify.
2. ~~Create the upload keystore~~ (done 2026-12-09). Keep it and its passwords backed up.
3. Create the Play Console app, accept the legal declarations, complete the trader status,
   and submit Data safety and the content rating.
4. Create a reviewer account on production for App access.
5. Provide at least 12 real testers' emails and send them `TESTER_MESSAGE.md`.
6. After the first upload, copy the Play App Signing SHA-256 (`POST_UPLOAD.md`).
7. Decide: find-order-by-email, the cookie-policy row for `esimprove_android_app`, Sentry /
   PostHog disclosure, the approximate-location answer.

## J. Earliest day the 14-day clock can start

The clock starts on the first day **12 testers are opted in** to a closed test whose release is
available to them (https://support.google.com/googleplay/android-developer/answer/14151465:
opted in "continuously for the preceding 14 days"). Before that you need: the deploy (C), the
signed AAB (D), the Play Console app and closed track, and the release passing Google's review,
whose duration Google does not guarantee. If every owner step were finished today and the
release were available today, the earliest start would be **2026-12-09**, and the earliest
production application **2026-12-23**. Realistically it starts on the day the 12th tester opts
in after the closed release is live; production access can be requested 14 days after that.

---

# Report of 2026-12-08 (tools, debug and unsigned builds)

Date: 2026-12-08. Branch `android-app` in the worktree `C:\Users\hp\esimprove-android`.
Nothing was pushed, merged or deployed. No Netlify, DNS, database, secret, payment, Whop or
USDT setting or code was changed. `ANDROID_APP_PURCHASE_MODE` is untouched (default `in_app`).

Status labels: **completed and verified**, **completed but unverified**, **blocked**.

## 1. Tool inventory and machine changes

**Status: completed and verified** (one hash not cross-checked, see the table).

Drive C: had about 4 GB free, so everything new was installed on **E:** (the owner asked
for this). Nothing was installed system-wide, nothing needed admin rights, and **no
permanent environment variable was set or changed**.

| Item | Location | Version | Integrity |
|---|---|---|---|
| Temurin JDK (x64) | `E:\android-dev\jdk\jdk-17.0.21.1+2` | OpenJDK 17.0.21.1 | zip SHA-256 `eafba094…6f08c87` matches Adoptium's published value |
| Android cmdline-tools | `E:\android-dev\android_sdk\cmdline-tools\latest` | 19.0 (`commandlinetools-win-13114758`) | zip SHA-256 `98b565cb…3505b003`. **Not cross-checked**: Google's download page timed out |
| platform-tools (adb) | `E:\android-dev\android_sdk\platform-tools` | 37.0.3 (adb 1.0.41) | sdkmanager (signed repo) |
| SDK platform | `E:\android-dev\android_sdk\platforms\android-36` | rev 2 | sdkmanager |
| build-tools (aapt2, apksigner) | `E:\android-dev\android_sdk\build-tools\36.1.0` | 36.1.0 | sdkmanager |
| bundletool | `E:\android-dev\bundletool\bundletool-all-1.18.3.jar` | 1.18.3 | SHA-256 `a099cfa1…1028e29` matches the GitHub release digest |
| Bubblewrap CLI | `E:\android-dev\bubblewrap-cli` (local npm install, not global) | @bubblewrap/cli 1.28.1 | npm registry; `bubblewrap doctor`: "Your jdkpath and androidSdkPath are valid." |
| Gradle | `E:\android-dev\gradle-home` (wrapper cache) | 8.11.1 (project wrapper) | wrapper |
| Node / npm (already present) | system | 24.22.0 / 11.19.1 | n/a |

Other machine changes:

- **Android SDK licence.** The owner approved accepting the Android SDK License. The
  non-interactive `sdkmanager --licenses` call accepted **all 8** licences. The 7 files the
  owner had not approved were deleted right away; only `licenses\android-sdk-license`
  remains. (Some optional packages, such as emulator system images, may ask again.)
- **Junction** `E:\android-dev\android_sdk\bin` → `cmdline-tools\latest\bin`. Bubblewrap's
  path check expects `<sdk>\bin`.
- **`C:\Users\hp\.bubblewrap\config.json`** was created with
  `{"jdkPath":"E:/android-dev/jdk/jdk-17.0.21.1+2","androidSdkPath":"E:/android-dev/android_sdk"}`.
- **`C:\Users\hp\.bubblewrap\_downloads\`** holds the JDK and cmdline-tools zips (about
  334 MB on C:). Safe to delete; left in place.
- **`E:\android-dev\android-user-home`** (`ANDROID_USER_HOME`) holds the automatically
  generated **debug** keystore (`debug.keystore`). This is not the upload key.
- **adb server.** An older adb server (protocol 40) from another installation was running.
  Starting adb 41 replaced it. Any other tool that used the old adb restarts its own server.
- Build logs: `E:\android-dev\logs-assembleDebug.txt`, `E:\android-dev\logs-release.txt`.

Environment variables were set **per command only**:

```
JAVA_HOME=E:\android-dev\jdk\jdk-17.0.21.1+2
ANDROID_HOME=E:\android-dev\android_sdk
GRADLE_USER_HOME=E:\android-dev\gradle-home
ANDROID_USER_HOME=E:\android-dev\android-user-home
```

To make them permanent for your user (your choice; not done), run these in PowerShell:

```powershell
[Environment]::SetEnvironmentVariable("JAVA_HOME", "E:\android-dev\jdk\jdk-17.0.21.1+2", "User")
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "E:\android-dev\android_sdk", "User")
[Environment]::SetEnvironmentVariable("GRADLE_USER_HOME", "E:\android-dev\gradle-home", "User")
[Environment]::SetEnvironmentVariable("ANDROID_USER_HOME", "E:\android-dev\android-user-home", "User")
```

Then add `E:\android-dev\android_sdk\platform-tools` and `%JAVA_HOME%\bin` to the user
`Path`. Run Bubblewrap with
`node E:\android-dev\bubblewrap-cli\node_modules\@bubblewrap\cli\bin\bubblewrap.js <command>`.

## 2. Debug APK

**Status: completed and verified** (build and static checks; not run on a device, see §4).

- File: `C:\Users\hp\esimprove-android\android\app\build\outputs\apk\debug\app-debug.apk`
- Size: 5,187,788 bytes. SHA-256 `31cc9eb4736b7644c14128f13feb2f634469e55696eeabe1a04b1ea5da9eb572`
- Build type: **debug**, signed with the auto-generated Android Debug key
  (`CN=Android Debug`, cert SHA-256 `e222a6ea…e17547a4`). This key must never go into
  assetlinks.
- `./gradlew assembleDebug`: BUILD SUCCESSFUL (18 min 29 s, first run with downloads).
- No Android-project build errors needed fixing. One harmless warning: the template's
  `package=` attribute in `AndroidManifest.xml` is ignored (AGP uses `namespace`).

## 3. Release APK and AAB (unsigned) and signing

**Unsigned release build: completed and verified. Signed AAB: blocked** (needs the owner's
upload key).

`./gradlew assembleRelease bundleRelease`: BUILD SUCCESSFUL in 5 min 10 s.

| File | Size (bytes) | Build type | SHA-256 |
|---|---|---|---|
| `C:\Users\hp\esimprove-android\android\app\build\outputs\apk\release\app-release-unsigned.apk` | 1,123,167 | release, **unsigned** (apksigner: "DOES NOT VERIFY, missing META-INF/MANIFEST.MF") | `8657a97d…2b74e012` |
| `C:\Users\hp\esimprove-android\android\app\build\outputs\bundle\release\app-release.aab` | 1,194,769 | release, **unsigned** (jarsigner: "jar is unsigned") | `dbe0ea0d…271bf5df` |

Validation (aapt2 for both APKs, bundletool `dump manifest` for the AAB). All three agree:

| Field | Value |
|---|---|
| Package ID | `com.esimprove.app` |
| versionCode / versionName | `1` / `1.0.0` |
| minSdk / targetSdk / compileSdk | 24 / 36 / 36 |
| Label / launch activity | `Esimprove` / `com.esimprove.app.LauncherActivity` |
| Permissions | only `com.esimprove.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (added by AndroidX core, app-private, signature level) |

No unexpected permissions. There is no `INTERNET` permission because the TWA hands the URL
to the user's browser, which does the networking. Notifications are off
(`enableNotifications: false`), so there is no `POST_NOTIFICATIONS`.

The build also regenerated `android/app/src/main/res/xml/shortcuts.xml` with the four
launcher shortcuts from `twa-manifest.json` (portal, destinations, compatibility, contact).
That generated file is committed so the source matches what the build produces.

**Upload key (owner action; nothing was generated or guessed).** Keep the keystore outside
the repository and every worktree, for example `E:\android-keys\` (backed up), plus a copy in
the password manager. Command (keytool prompts for both passwords; type them yourself):

```powershell
New-Item -ItemType Directory -Force E:\android-keys
& "E:\android-dev\jdk\jdk-17.0.21.1+2\bin\keytool.exe" -genkeypair -v -keystore "E:\android-keys\esimprove-upload.jks" -alias esimprove-upload -keyalg RSA -keysize 2048 -validity 10000
```

Signed build afterwards. Bubblewrap prompts for the passwords, or reads
`BUBBLEWRAP_KEYSTORE_PASSWORD` / `BUBBLEWRAP_KEY_PASSWORD` from the current shell only:

```powershell
cd C:\Users\hp\esimprove-android\android
node E:\android-dev\bubblewrap-cli\node_modules\@bubblewrap\cli\bin\bubblewrap.js build --signingKeyPath="E:\android-keys\esimprove-upload.jks" --signingKeyAlias=esimprove-upload
```

Outputs `app-release-bundle.aab` (upload to Play) and `app-release-signed.apk`. Both are
git-ignored. `android/README.md` §2–4 now gives this keystore location and command.

**versionCode policy.** Every Play upload needs a strictly higher `versionCode` than any
earlier upload on any track. Start at `1` / `1.0.0`. For each later upload run
`bubblewrap update --appVersionName=<x.y.z>`, which raises `appVersionCode` by one, and
commit the updated `twa-manifest.json` and `app/build.gradle`. Never reuse or lower a code.

**Git ignore check.** `git check-ignore -v` confirms these are ignored:
`android/app/build/` (all APK/AAB outputs), `android/.gradle/`, `android/local.properties`,
`*.keystore`, `*.jks`, `keystore.properties` and `*.aab` (plus `*.apk` and `*.idsig`).
`git status` shows no build output, key or package tracked.

## 4. Emulator and physical-device testing

**Status: blocked.** No result is claimed for either.

- **Emulator: blocked.** The Android Emulator needs the Windows Hypervisor Platform (WHPX).
  On this PC `HypervisorPlatform` and Hyper-V are disabled (`VirtualMachinePlatform` is on).
  Turning WHPX on needs admin rights and a reboot. That is a system change, so it was not
  made. Owner action, in an **admin** PowerShell:

  ```powershell
  Enable-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform
  ```

  Reboot. After that the agent can install the emulator and a system image on E: (about
  42 GB free there), with `ANDROID_AVD_HOME=E:\android-dev\avd`, and run the browse-only
  tests.
- **Physical device: blocked.** `adb devices` lists no device. To test: enable Developer
  options → USB debugging on the phone, connect it, accept the RSA prompt, then
  `adb install -r <apk>`.
- **Planned tests once a target exists** (production browse only): launch, home,
  destinations, a plan page, compatibility, guides, legal pages, back navigation, launcher
  shortcuts and offline (airplane mode → offline page). No sign-in, register, cart or
  checkout on production. Account, deletion and purchase-flow checks only against a local
  demo-mode server or a preview deployment the owner provides.
- **Expected for any debug or upload-key build: a URL bar is shown.** That is correct
  behaviour, not a failure. The full-screen preview uses Chrome's local TWA switch
  (`chrome://flags` → "Enable command line on non-rooted devices", plus
  `--disable-digital-asset-link-verification-for-url="https://esimprove.com"` in
  `/data/local/tmp/chrome-command-line`). It is a **local test only**; the steps are in
  `android/README.md` §3.

## 5. Digital Asset Links / TWA verification

**Status: blocked** until the Play App Signing SHA-256 is known and live and a Play-signed
build opens without a URL bar.

- Package name confirmed: `com.esimprove.app` in `twa-manifest.json`, `app/build.gradle`,
  the built APK/AAB and `lib/android-app.ts` (`ANDROID_PACKAGE_NAME`).
- `PLAY_APP_SIGNING_SHA256_FINGERPRINTS` is `[]`, so `/.well-known/assetlinks.json` serves
  `[]` (header `X-Asset-Links-Status: unconfigured`). Covered by `tests/android-app.test.ts`.
- Production today: `https://esimprove.com/.well-known/assetlinks.json`,
  `/manifest.webmanifest` and `/icons/icon-512.png` all return **404**, because this branch
  is not deployed. Expected.
- No placeholder, debug or upload-key fingerprint was inserted anywhere.

**Prepared change, not applied** (do it only with the real value from Play Console →
Release → Setup → App signing → "App signing key certificate" → SHA-256):

`lib/android-app.ts`:

```ts
export const PLAY_APP_SIGNING_SHA256_FINGERPRINTS: readonly string[] = [
  "<PASTE PLAY APP SIGNING SHA-256 HERE, format AB:CD:…, 32 pairs>",
];
```

`tests/android-app.test.ts`: replace the line
`expect(PLAY_APP_SIGNING_SHA256_FINGERPRINTS).toEqual([]);` with:

```ts
    expect(PLAY_APP_SIGNING_SHA256_FINGERPRINTS.length).toBeGreaterThan(0);
    expect(validFingerprints(PLAY_APP_SIGNING_SHA256_FINGERPRINTS)).toEqual([...PLAY_APP_SIGNING_SHA256_FINGERPRINTS]);
```

and change the "serves an empty statement list" test to expect status `configured` and one
`delegate_permission/common.handle_all_urls` statement for `com.esimprove.app` with that
fingerprint. Then run `npm test`, open a PR, and deploy **only after the owner approves**.

Verify after deployment: `curl.exe -s https://esimprove.com/.well-known/assetlinks.json`,
then Google's checker
`https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://esimprove.com&relation=delegate_permission/common.handle_all_urls`,
then install from the Play internal testing track and confirm there is no URL bar.
References: https://developer.chrome.com/docs/android/trusted-web-activity/android-for-web-devs
and https://support.google.com/googleplay/android-developer/answer/9842756.

## 6. Safety

**Status: completed and verified.**

- Changes in this phase: `docs/android/BUILD_REPORT.md` (new), `android/README.md`
  (keystore outside the repo, signing command, local full-screen test, no upload-key
  fingerprint on the site), and `android/app/src/main/res/xml/shortcuts.xml` (generated by
  the build). Nothing outside `/android` and `docs/android`. `lib/android-app.ts` was not
  modified.
- No keystore, password, APK, AAB or build output is committed. No `.env` file was read.
- No production account action: no sign-in, registration, cart or checkout. The only
  production requests were three read-only HTTP status checks (§5).
- No push, merge, deploy or Netlify change.

## 7. Blockers, next action, owner

| # | Blocker | Next action | Owner |
|---|---|---|---|
| 1 | Signed AAB | Create the upload key outside the repo (§3 command), then run the signed `bubblewrap build` | Owner (key), then agent or owner (build) |
| 2 | Emulator | Enable `HypervisorPlatform` (admin) and reboot; then the agent installs the emulator and image on E: and runs the browse-only tests | Owner, then agent |
| 3 | Physical device | Connect a phone with USB debugging; then install and run the browse-only tests | Owner, then agent |
| 4 | Website prerequisites live | Review the `android-app` branch, merge and deploy (manifest, icons, assetlinks route, deletion page) | Owner approval |
| 5 | Play Console app and App Signing SHA-256 | Create the app in Play Console, upload the first signed AAB to internal testing, copy the App signing SHA-256 | Owner |
| 6 | Digital Asset Links | Apply the §5 prepared change with the real SHA-256, test, PR, deploy (with approval), verify no URL bar on the Play build | Agent after owner provides the value and approves |
| 7 | cmdline-tools hash | Compare `98b565cb657b012dae6794cefc0f66ae1efb4690c699b78a614b4a6a3505b003` with https://developer.android.com/studio#command-line-tools-only | Anyone |
| 8 | Payments policy question | See `PAYMENTS_OPEN_QUESTION.md` before submitting for review | Owner |

Nothing here guarantees Play approval, and the TWA is **not** verified yet.
