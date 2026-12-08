# Android app (TWA) readiness audit

Date: 2026-12-08. Branch: `android-app`, based on `origin/main` at `7f34500`.
Scope: what stands between https://esimprove.com and a good, installable Trusted Web
Activity (TWA) that Google Play can accept. The findings come from reading the code on this
branch and the official pages cited below. Production was not inspected or changed.

Severity: **P0** blocks the app or a Play submission. **P1** is a serious user-facing or
review risk. **P2** is quality. **P3** is polish.

Status: **fixed** means fixed on this branch. **owner** means only the owner can resolve it.
**recommended** means it was moved to [RECOMMENDATIONS.md](RECOMMENDATIONS.md).

## Ranked findings

| # | Sev | Area | Finding | Status |
|---|-----|------|---------|--------|
| 1 | P0 | TWA verification | There was no `/.well-known/assetlinks.json`. Without a valid Digital Asset Links statement for the package and its **Play App Signing** SHA-256 fingerprint, the TWA falls back to a Custom Tab with a URL bar, so it looks like a browser and not an app. | fixed (route added; it returns `[]` until the owner adds the real fingerprint) + owner |
| 2 | P0 | PWA | There was no web app manifest. Bubblewrap builds the Android project from the manifest (name, icons, colours, start URL), and Chrome needs it for installability. | fixed |
| 3 | P0 | PWA | There were no PNG icons at 192/512 px and no maskable icon. Only `icon.svg`, `favicon.ico` and `apple-icon.png` existed. Android launcher icons and the splash screen need raster and maskable icons. | fixed |
| 4 | P0 | Play policy | **Account deletion.** Play requires an in-app path to delete the account and a web resource where users can request deletion. The web resource must name the app or developer and make the deletion path prominent ([answer/13327111](https://support.google.com/googleplay/android-developer/answer/13327111)). The privacy-request flow existed, but the portal profile had no visible "Delete my account" entry, and there was no dedicated public deletion page. | fixed |
| 5 | P0 | Android build | There was no Android project and no JDK or Android SDK on this machine. | Bubblewrap 1.28.1 project generated and statically validated; it was **not compiled** here, so the build must run on the owner's machine (see `/android/README.md`) |
| 6 | P1 | Play policy: payments | Whether eSIM data plans count as "digital goods consumed in-app", which need Play Billing, or as a service consumed outside the app is unresolved. Play's Payments policy names physical services and telecom bill remittance as exclusions, but says nothing about eSIM or mobile data. | owner (see [PAYMENTS_OPEN_QUESTION.md](PAYMENTS_OPEN_QUESTION.md)); a purchase-mode switch was added, defaulting to current behaviour |
| 7 | P1 | Offline / errors | A cold start or navigation without a network showed Chrome's dinosaur page inside the app. Play reviewers and users read that as a broken app. | fixed (service worker with a static offline page) |
| 8 | P1 | Mobile UX | The mobile navigation and account menu are `<details>` elements in the header, and nothing closes them after a client-side navigation. After tapping a link the menu stays open over the new page. In a full-screen TWA this is the most visible navigation bug. | fixed (they now close on route change) |
| 9 | P1 | Store listing / branding | `theme-color` was not set, so the Android status bar and task switcher used defaults. | fixed (`viewport.themeColor` + manifest) |
| 10 | P1 | Play policy: webview spam | Play does not allow apps whose primary purpose is a webview of a site **without the owner's permission** ([answer/9899034](https://support.google.com/googleplay/android-developer/answer/9899034)). The owner publishes their own site, so the permission condition is met. The listing must still show real app value: account, My eSIMs, QR install. | owner (listing copy) |
| 11 | P1 | Eligibility | New personal developer accounts must run a closed test with at least 12 testers for 14 consecutive days before production access ([answer/14151465](https://support.google.com/googleplay/android-developer/answer/14151465)). | owner |
| 12 | P1 | Target API | New apps and updates must target Android 16 (API 36) from 31 Aug 2026 ([answer/11926878](https://support.google.com/googleplay/android-developer/answer/11926878)). Bubblewrap's template sets `targetSdkVersion`, so this must be checked after `bubblewrap update` with the installed CLI version. | generated project targets API 36 (test-enforced); owner to recheck at build time |
| 13 | P2 | eSIM install on the same phone | A buyer who opens the app on the phone that will hold the eSIM cannot scan a QR shown on that same screen. The activation page offers the full `LPA:1$…` string with one copy button. Android's manual flow often asks for the **SM-DP+ address** and **activation code** separately. | fixed (separate copy buttons for SM-DP+ and code, derived from the same LPA string; parser unit-tested, card not seen with a real order) |
| 14 | P2 | TWA links | Same-origin links with `target="_blank"` (legal links in checkout and registration) open a new Chrome tab outside the TWA. This is intentional in checkout, because it keeps the form, but it is jarring. Cross-origin links (bscscan, WhatsApp, editorial references) correctly leave the app. | left as is; documented |
| 15 | P2 | Errors | There was no `app/global-error.tsx`. A crash in the root layout shows Next's bare default page, with no way home. | fixed |
| 16 | P2 | Tap targets | Several controls are under the 48×48 dp Android guideline: explorer tabs (36 px), `.es-app-cta` (30 px), small badges and pills. Most are not primary actions. | primary ones fixed with a coarse-pointer media query; the rest recommended |
| 17 | P2 | Performance | Every HTML page is `force-dynamic`, which is necessary because of the CSP nonce. Static assets are immutable under `/_next/static`. Caching them with a service worker removes repeat downloads on mobile networks. | fixed (cache-first for static assets only) |
| 18 | P2 | RTL | The CSS uses about 120 physical `left/right` properties against 46 RTL overrides. PR #5 rewrites much of this with logical properties, so changing it here would conflict. | recommended (after PR #5) |
| 19 | P3 | App shortcuts | No launcher shortcuts were defined. | fixed (My eSIMs, Destinations, Compatibility, Help) |
| 20 | P3 | Pull-to-refresh / overscroll | Chrome's pull-to-refresh is fine in a TWA. No change. | n/a |

## Security review of the PWA additions

- **CSP**: the existing policy already contains `worker-src 'self' blob:` and `manifest-src 'self'`.
  **No CSP change was needed**, and none was made. The CSP nonce, HSTS, `X-Frame-Options`,
  `frame-ancestors 'none'` and the Permissions-Policy are untouched.
- **Service worker** (`public/sw.js`):
  - It caches only same-origin `GET` requests for `/_next/static/*`, `/flags/*`, `/brand/*`
    and `/icons/*` (fonts are under `/_next/static/media`).
  - It **never** caches navigations or HTML. Every page carries a per-request nonce, and
    authenticated pages, account data, checkout, payment responses, `/api/*`, RSC payloads,
    `/_next/image` and server actions always go straight to the network.
  - Navigations use network-only. On a network error the worker serves the precached static
    `/offline.html`, which has no scripts, no personal data and no account links.
  - On activate it deletes old caches, and it has a kill switch (see
    [RECOMMENDATIONS.md](RECOMMENDATIONS.md) § Service worker rollback).
- **assetlinks.json** is served from a committed, reviewable config (`lib/android-app.ts`).
  Fingerprints are validated against the SHA-256 colon-hex format. While no fingerprint is
  configured, the route returns an empty statement list `[]`. A fake or placeholder
  fingerprint is never published.
- **Account deletion** reuses the existing privacy-request flow, so its rate limits, honeypot
  and admin identity verification are unchanged. No new deletion endpoint was added.
- **Payments**: Whop, USDT, checkout, prices and supplier logic are unchanged. No Play Billing
  was added.

## Accessibility notes

- The new pages use the existing heading, landmark and `role="status"` patterns.
- `offline.html` has a `lang` attribute and readable contrast, and works without CSS.
- Copy buttons keep accessible labels in all four languages.

## Not audited (needs a running production-like build)

- A Lighthouse run against a production build. Lighthouse 12 removed the PWA category, so
  installability was checked against the manifest criteria instead.
- Real-device TWA verification, which needs a signed build plus a live `assetlinks.json`.

## Verification log (2026-12-08, local production build on port 3005, demo mode)

- `/manifest.webmanifest` is linked from every page; `theme-color` is `#ffffff`.
- `/.well-known/assetlinks.json` returns `200 []` with `X-Asset-Links-Status: unconfigured`,
  and every existing security header is unchanged.
- `/sw.js` is served `no-cache, no-store`; `/offline.html` returns 200.
- Service worker behaviour is covered by `tests/service-worker-behaviour.test.ts`, which runs
  the real `public/sw.js` in a sandbox. **Registration could not be observed in a browser**:
  the embedded browser used here rejects service-worker registration for every script (an
  environment limit, not a site error). Check in desktop Chrome DevTools → Application →
  Service workers after deployment.
- At a 375 px touch viewport: the mobile menu closes after navigation, header icons measure
  44×44, and there is no horizontal overflow on the home page or `/ar/delete-account` (RTL).
- Account deletion end to end: a new local test account → profile "Delete my account" →
  form opens with "Delete my account or personal data" and the email prefilled → request
  recorded and verified straight away (signed-in email match).
- Found and fixed during this check: `/privacy/request` crashed because a server component
  called a helper from a `"use client"` module. The build and typecheck did not catch it.
- On phones the profile's delete card sits below the settings form, which is the last item
  on the page. It is in the account settings area as Play's FAQ suggests; a more prominent
  placement is a design choice for the owner.
