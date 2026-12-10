# Data safety form: draft (do not submit without owner review)

Status: **draft**. It is based only on the code on branch `android-app` and the privacy policy
text in `lib/legal-content/en.ts` (served at https://esimprove.com/legal/privacy). Items marked
**UNCONFIRMED** depend on production settings that were not inspected (environment variables
were not read) or on an owner decision. Google's guide:
https://support.google.com/googleplay/android-developer/answer/10787469

Scope note: the app is a Trusted Web Activity. It shows https://esimprove.com in Chrome, and
the app's own APK collects nothing and has no permissions besides an AndroidX-internal one.
Google expects the form to cover data handled through the web content the app shows, so the
answers below describe the website as used inside the app with
`ANDROID_APP_PURCHASE_MODE=website_only` (no purchases in the app).

## Overview answers

| Question | Proposed answer | Basis |
|---|---|---|
| Does your app collect or share any of the required user data types? | **Yes** | Account sign-in, support forms, privacy requests |
| Is all of the user data collected by your app encrypted in transit? | **Yes** | HTTPS only; `Strict-Transport-Security` header in `next.config.ts` |
| Do you provide a way for users to request that their data is deleted? | **Yes** | In app: Profile & security → Delete my account; web: https://esimprove.com/delete-account |
| Account creation methods | Username/email and password; OAuth (Google, Apple) | `lib/auth`, privacy policy §4 |
| Delete account URL | https://esimprove.com/delete-account | `app/delete-account/page.tsx` |

## Data types: collected

"Collected" means sent off the device to Esimprove's servers. "Optional" means the user can use
the app without providing it.

| Data type (Play category) | Collected? | Optional? | Purposes | Basis in code / policy |
|---|---|---|---|---|
| **Personal info → Name** | Yes | Optional (account name; not needed to view an order by link) | Account management, App functionality | Privacy policy §2 "Account data" |
| **Personal info → Email address** | Yes | Required for an account; optional for browsing | Account management, App functionality, Developer communications (order and eSIM emails when enabled) | §2, §4 (Resend "when enabled") |
| **Personal info → User IDs** | Yes | Required for an account | Account management, Fraud prevention / security | Session and account IDs, §2 "Security data" |
| **Financial info → Purchase history** | Yes (orders made on the website are shown in the app) | Required to view orders | App functionality, Account management | §2 "Order data" |
| **Financial info → Payment info** | **No** in `website_only` mode (no payment form in the app) | — | — | `isAppBlockedPath`, `app/android-app.css`. **UNCONFIRMED** if the owner ever enables `in_app` or `whop_only` (then Whop's card form appears and this must be revisited) |
| **Messages → Other in-app messages** | Yes (support tickets and contact form messages) | Optional | Customer support | §2 "Support and privacy requests" |
| **App activity → App interactions** | Yes, **only with analytics consent** | Optional | Analytics | §2 "Analytics (only with consent)"; `components/analytics-tracker.tsx` |
| **Device or other IDs** | Yes, **only with analytics consent** (random pseudonymous visitor ID, stored hashed) | Optional | Analytics | Cookie policy §3 `es_analytics_visitor` |
| **Location → Approximate location** | **UNCONFIRMED.** Analytics derives an approximate country | Optional (consent) | Analytics | §2 Analytics row. Google defines approximate location as an area of 3 km² or more; whether country-level counts is the owner's call. Answering "Yes, optional, Analytics" is the cautious choice |
| **App info and performance → Crash logs / Diagnostics** | **UNCONFIRMED.** Sentry error reporting exists in code and switches on only when `NEXT_PUBLIC_SENTRY_DSN` is set | — | App functionality / Analytics | `lib/observability/sentry-*.ts` (`sendDefaultPii: false`, scrubbing). Not listed in the privacy policy |
| **App activity / Device IDs via PostHog** | **UNCONFIRMED.** PostHog exists in code and switches on only when `NEXT_PUBLIC_POSTHOG_KEY` is set | — | Analytics | `lib/observability/posthog-*.ts`. Not listed in the privacy policy |
| Contacts, photos, files, audio, calendar, health, precise location, web browsing history, SMS, call logs | **No** | — | — | Privacy policy: "We do not ask for identity documents, date of birth, precise location or contacts." The app requests no Android permissions |

## Data types: shared

Google does not count transfers to service providers that process data on the developer's
behalf as "sharing" (guide linked above, "Data sharing" exceptions).

| Recipient | Proposed answer | Note |
|---|---|---|
| Netlify, Neon, eSIM Access, Resend, NodeReal | Not "shared" (service providers) | Privacy policy §4 |
| Google / Apple sign-in | Not "shared" (user-initiated, to sign in) | §4 |
| Whop | Not reachable in the app in `website_only` mode | Revisit if purchases are ever enabled in the app |
| Advertising networks, data brokers | **None** | §4: "We do not sell your personal data and do not use it for advertising profiles." |

Proposed answer to "Does your app share user data with third parties?": **No**, subject to
the UNCONFIRMED items above.

## Security practices

- Data encrypted in transit: **Yes**.
- Users can request deletion: **Yes** (in app and at https://esimprove.com/delete-account).
- Independent security review (MASA): **No** (not done; do not claim it).
- Committed to Play Families policy: **Not applicable** (not a children's app).

## Owner actions before submitting

1. Confirm whether Sentry and PostHog are switched on in production. If yes, add them to the
   form (Diagnostics / App interactions) **and** to the privacy policy's provider table.
2. Decide the approximate-location answer.
3. The app stores one new per-tab flag in session storage, `esimprove_android_app`. It is
   not a cookie, holds no personal data and is never sent to the server. Consider adding a
   row to the cookie policy's "Strictly necessary storage" table, for example:
   `esimprove_android_app | Session storage | Remembers that this tab was opened by the
   Esimprove Android app, to show the app layout | Until you close the app`.
4. Re-check every answer if `ANDROID_APP_PURCHASE_MODE` changes.
