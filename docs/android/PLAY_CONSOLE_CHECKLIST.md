# Play Console: click-by-click checklist (closed test)

Use this if you do the Play Console steps yourself, or to follow along if you let the agent
drive a browser tab. Menu names follow the current Play Console layout and may move; Google's
overview: https://support.google.com/googleplay/android-developer/answer/9859455 (Prepare your app for review)

**STOP points** (the owner does these, never the agent): sign-in and passwords; identity,
address, trader details, payments profile and account settings; the Developer Program
Policies and US export laws declarations; Data safety submission; content rating submission;
the app's trader declaration; anything about payments, billing, fees or account type;
"Send for review" / starting the rollout.

Files referenced: `PLAY_LISTING/LISTING_TEXT.md`, `PLAY_LISTING/DATA_SAFETY_DRAFT.md`,
`PLAY_LISTING/CONTENT_RATING_AND_FORMS.md`, `PLAY_LISTING/graphics/`,
`PLAY_LISTING/screenshots/`, `PLAY_LISTING/TESTER_MESSAGE.md`.

## A. Create the app

1. https://play.google.com/console → **Home** → **Create app**.
2. App name: `Esimprove`
3. Default language: **English (United States) – en-US**
4. App or game: **App**. Free or paid: **Free** (cannot be changed to paid later).
5. Declarations: **STOP, owner** ticks Developer Program Policies and US export laws.
6. **Create app**.

## B. Store listing (Grow users → Store presence → Main store listing)

1. App name `Esimprove`; Short description and Full description from `LISTING_TEXT.md`
   (English).
2. App icon: `graphics/play-icon-512.png` (512 × 512).
3. Feature graphic: `graphics/feature-graphic-1024x500.png` (1024 × 500, no transparency).
4. Phone screenshots: the PNGs in `screenshots/` (2 to 8, portrait).
5. **Save**. Then **Add translations** → Spanish (es-ES), French (fr-FR), Arabic (ar) and paste
   each language's text from `LISTING_TEXT.md`. Reuse the graphics; upload
   `screenshots/06-ar-home-rtl.png` for Arabic if you want a localized screenshot.
6. Store settings (**Store presence → Store settings**): category **Travel & Local**; contact
   email and website https://esimprove.com.

## C. App content (Policy and programs → App content)

Fill each card from `CONTENT_RATING_AND_FORMS.md`:

1. Privacy policy → `https://esimprove.com/legal/privacy` → Save.
2. Ads → **No** → Save.
3. App access → "All or some functionality is restricted" → add the instructions and **your**
   reviewer account (owner types the credentials) → Save.
4. Content rating → start questionnaire with the proposed answers → **STOP, owner submits**.
5. Target audience → 18 and over → Save.
6. News apps → No. Government apps → No. Financial features → "doesn't provide" (owner
   confirms). Health → No. Advertising ID → No.
7. Data safety → enter answers from `DATA_SAFETY_DRAFT.md` after resolving its UNCONFIRMED
   items → **STOP, owner submits**.
8. Account deletion → URL `https://esimprove.com/delete-account` → Save.
9. Trader status for this app (if shown) → **STOP, owner**.

## D. Closed testing track

1. **Test and release → Testing → Closed testing** → **Create track** (or use the default
   "Closed testing - Alpha").
2. **Countries/regions**: choose where your testers are.
3. **Testers** → create an email list with the real testers you provide (at least 12 for the
   14-day rule; https://support.google.com/googleplay/android-developer/answer/14151465) →
   feedback URL or email → **Save**. Copy the **opt-in link** for `TESTER_MESSAGE.md`.

## E. Release

1. In the closed track → **Create new release**.
2. Play App Signing: accept **Google-generated app signing key** (default). This is the key
   whose SHA-256 goes into assetlinks later (`POST_UPLOAD.md`).
3. Upload the signed `app-release-bundle.aab` (path in `BUILD_REPORT.md`).
4. Release name `1 (1.0.0)`. Release notes (en-US):
   `First test version: view your eSIMs and QR codes, install guides, compatibility checker, help and account deletion.`
5. **Next** → read every warning → **Save**.
6. **STOP, owner**: **Send for review** / **Start rollout to Closed testing**.

## F. After the release is available to testers

1. Send `TESTER_MESSAGE.md` to your testers yourself.
2. Follow `POST_UPLOAD.md` to add the Play App Signing SHA-256 to the website.
3. Note the date the 12th tester opted in: the 14-day clock runs from the day at least 12
   testers have been opted in continuously.
