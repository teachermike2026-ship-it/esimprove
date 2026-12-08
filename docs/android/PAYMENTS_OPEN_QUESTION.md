# Open question: does Google Play require Play Billing for eSIM plans?

Status: **open; the owner is asking Google.** This document records what the official
policy pages say, what they do not say, and how the app is built so either answer can be
applied without rework. It is not legal advice and makes no prediction of Google's answer.
Nothing here guarantees Play approval.

Pages read on 2026-12-08:

- Payments policy: https://support.google.com/googleplay/android-developer/answer/9858738
- Understanding Google Play's Payments policy (FAQ): https://support.google.com/googleplay/android-developer/answer/10281818
- Play Billing in a Trusted Web Activity: https://developer.chrome.com/docs/android/trusted-web-activity/play-billing

## What the policy says

1. **Digital goods and services need Play Billing.** Apps that require or accept payment
   for in-app features, services, digital content or goods must use Google Play's billing
   system, unless sections 3, 8 or 9 of the policy apply (answer/9858738, section 2).
2. **Physical goods and services must *not* use Play Billing** (section 3.1). The listed
   examples include physical services "such as transportation services, cleaning services,
   airfare, gym memberships, food delivery, tickets for live events". Section 3.1 also
   excludes paying a credit card or utility bill, and gives cable and telecommunications
   services as utility-bill examples.
3. **Things consumed outside the app.** The FAQ says that purchases of digital goods or
   services that can only be consumed outside a Play-distributed app do not require Play
   Billing. Its examples are ringtones usable on the device but not in the app, and
   web-only content (answer/10281818).
4. **Consumption-only apps are allowed.** The FAQ says Google Play allows any app to be
   consumption-only, meaning nothing can be bought inside the app. Such an app may say
   that other purchase options exist, but **without direct links**; the FAQ's example
   wording is "Go to our website…". Links to account, privacy or help pages are allowed
   as long as those pages do not lead on to a payment method.
5. **Steering.** Outside the alternative-billing programs, an app "may not lead users to a
   payment method other than Google Play's billing system", including through in-app
   webviews, buttons or links (section 4).
6. **Regional programs** (sections 8 and 9 and the FAQ): alternative or user-choice billing
   exists for some regions (EEA under the DMA, India, South Korea and a user-choice pilot),
   and there are US options while a court order stays in effect. Each needs enrolment and
   has its own rules. The pages read here give no program dates.

## What the policy does not say

- No page mentions **eSIM, SIM, mobile data plans or connectivity** sold as a product.
- An eSIM data plan is bought in the app, but it is used by the phone's cellular modem
  through the operating system. It is not used inside the Esimprove app. Whether Google
  treats that as a physical or telecom service (section 3), as a digital good used outside
  the app (FAQ point 3), or as an in-app digital purchase (section 2) is exactly the
  question for Google. **Do not assume an answer.**

## Questions to send to Google (suggested)

1. Our app sells prepaid travel eSIM data plans. The customer installs an eSIM profile in
   the device's cellular settings, and the plan is consumed by the mobile network, not
   inside our app. Is this a digital good that requires Google Play's billing system, or a
   service consumed outside the app that falls under section 3 or the "consumed outside
   the app" guidance?
2. If Play Billing is required, can the app be **consumption-only** instead (customers view
   and install eSIMs they bought on our website), and which wording may it show about
   buying on the website?
3. Are telecom-specific rules relevant (the FAQ's carrier billing section)?

## How the app is prepared for either answer

The website's checkout (Whop card and USDT) is **unchanged**. No Play Billing code was
added.

| Answer from Google | What to do | Code change needed |
|---|---|---|
| Not a digital good: website checkout allowed in the app | Keep `ANDROID_APP_PURCHASE_MODE` unset (default `in_app`) | none |
| Play Billing required, and the owner chooses **consumption-only** | Set `ANDROID_APP_PURCHASE_MODE=website_only` in the deployment environment and redeploy | none to switch; see "Gaps" below for a full consumption-only experience |
| Play Billing required, and the owner wants **in-app purchase** | A separate project: Digital Goods API + Payment Request in the TWA (`features.playBilling` in `android/twa-manifest.json`), Play products, server-side purchase verification and acknowledgement (Google refunds unacknowledged purchases after three days, per the TWA Play Billing page) | large; not started |

### What `website_only` does today

- The app opens `/?source=android-app`. Chrome also reports an `android-app://com.esimprove.app`
  referrer. Either signal is stored in `sessionStorage` (not a cookie, never sent to the
  server).
- In that mode, inside the app, `/checkout`, `/checkout/pay/*` and `/checkout/crypto/*`
  show "Purchases are not available in the app" and a link to **My eSIMs**. There is **no
  link to a payment page** (section 4). `/checkout/success`, the portal, orders and QR
  codes keep working.
- On the website itself (any normal browser) checkout is unaffected.

### Gaps before relying on `website_only`

- Plan pages still show "Buy" buttons inside the app. They lead to the notice, not to
  payment, but a reviewer may still read them as purchase UI. Hiding them in the app is
  listed in [RECOMMENDATIONS.md](RECOMMENDATIONS.md).
- Detection is client-side. On a slow device the checkout HTML can flash before the
  notice replaces it. A server-side signal (for example a first-party cookie set from
  `?source=android-app`) would remove the flash; it needs a privacy and cookie-policy
  review first.
- The wording of any "buy on our website" message must follow the FAQ's no-direct-link
  rule. The current notice deliberately says nothing about where to buy.
