# Play Console "App content" forms: proposed answers (owner reviews and submits)

Status: **draft**. Nothing here has been submitted. The agent stops before every legal
declaration, the content-rating submission and the Data safety submission. Answers assume
`ANDROID_APP_PURCHASE_MODE=website_only` (no purchases in the app).

Where Play Console shows these forms: **Policy and programs → App content** (in older layouts,
**Monitor and improve → Policy → App content**). Overview:
https://support.google.com/googleplay/android-developer/answer/9859455

## 1. Privacy policy

- URL: **https://esimprove.com/legal/privacy**
- It must be live, public and not a PDF. It is live today (the page exists on `main`).

## 2. Ads

- "Does your app contain ads?" **No.** The site shows no ads, and the privacy policy says it
  uses no advertising cookies.

## 3. App access

Some features (My eSIMs, profile, account deletion inside the profile) need sign-in. Google
requires working access instructions for reviewers
(https://support.google.com/googleplay/android-developer/answer/9859455, "App access").

**Conflict to resolve (owner):** reviewers test the uploaded app, and the app always opens the
**live** site https://esimprove.com. A demo account on a local or preview copy cannot be reached
by reviewers through the app. Options:

1. **Recommended:** create a dedicated reviewer account on production yourself (an email you
   control, a strong password kept in your password manager) and enter it in this form. The
   agent will not create, sign in to or store credentials for production accounts.
2. If the account has no orders, say so. My eSIMs then shows its empty state, which is honest.
   Do not create fake orders.

Proposed text (English, with placeholders you fill in yourself in Play Console):

> All features that do not need an account are available without signing in: destinations,
> plan details, install guides, the phone compatibility checker, help pages and the account
> deletion page (https://esimprove.com/delete-account).
> To see My eSIMs and the profile (including Profile & security → Delete my account), sign in
> with: Username: <reviewer email>  Password: <entered in Play Console only>.
> Plans cannot be purchased in the app. The account has no orders, so My eSIMs shows an
> empty state.

Pick "All or some functionality is restricted" and add these instructions.

## 4. Content rating (IARC questionnaire)

Help: https://support.google.com/googleplay/android-developer/answer/9898843

- Email for IARC: the owner's support address.
- Category: **"All Other App Types"** (not a game, not social, not a reference/news app).
- Proposed answers (all **No** unless stated):
  - Violence, fear, sexual content, nudity, crude humour, profanity: **No**.
  - Drugs, alcohol, tobacco references: **No**.
  - Gambling or simulated gambling: **No**.
  - Hate speech or discrimination: **No**.
  - Does the app allow users to interact or exchange content with other users? **No.** Support
    tickets go only to Esimprove staff; there is no user-to-user messaging or public content.
  - Does the app share the user's current location with other users? **No.**
  - Does the app allow users to buy digital goods? **No** in `website_only` mode.
  - Is this a web browser or search engine? **No.** (It shows only the developer's own site.)
- Expected outcome: the lowest rating in most regions. The real rating is whatever IARC
  returns. **Stop: the owner submits the questionnaire.**

## 5. Target audience and content

Help: https://support.google.com/googleplay/android-developer/answer/9867159

- Target age groups: **18 and over** only. The terms and privacy policy say the service is not
  aimed at children.
- "Could your store listing unintentionally appeal to children?" **No.**

## 6. News apps

- **No.**

## 7. Data safety

- Use `DATA_SAFETY_DRAFT.md` after resolving its UNCONFIRMED items. **Stop: the owner submits.**

## 8. Government apps

- **No.**

## 9. Financial features

Help: https://support.google.com/googleplay/android-developer/answer/13849271

- Proposed: **"My app doesn't provide any financial features."** The app sells nothing, holds
  no money and offers no loans, banking, crypto exchange or wallet features. (The website
  accepts USDT as a payment method, but that is not offered in the app.) Owner to confirm.

## 10. Health apps

- **No.**

## 11. Advertising ID

Help: https://support.google.com/googleplay/android-developer/answer/6048248

- "Does your app use advertising ID?" **No.** The built manifests contain no
  `com.google.android.gms.permission.AD_ID` permission (checked with aapt2 and bundletool, see
  `BUILD_REPORT.md`).

## 12. Account deletion

Help: https://support.google.com/googleplay/android-developer/answer/13327111

- "Does your app allow users to create an account?" **Yes.**
- Delete account URL: **https://esimprove.com/delete-account**. The page names the app and the
  developer and explains what is deleted and kept.
- In-app path: **Profile & security → Delete my account**.
- "Do you provide a way for users to request that some or all of their data is deleted without
  deleting their account?" **Yes**: the privacy request form's type "Delete my account or
  personal data" (plus "other") lets users say which data to delete. Owner to confirm the
  team handles partial deletion requests.

## 13. Legal declarations: STOP, owner only

The agent will **not** answer or accept any of these:

- Developer Program Policies and US export laws declarations (shown when creating the app).
- Trader / non-trader status for the app (EU Digital Services Act).
- Anything about payments, billing, fees, merchant account or account type.

## Store settings proposal

- App or game: **App**. Free or paid: **Free**. Category: **Travel & Local**.
- Contact details: support email from https://esimprove.com/legal/notice; website
  https://esimprove.com.
