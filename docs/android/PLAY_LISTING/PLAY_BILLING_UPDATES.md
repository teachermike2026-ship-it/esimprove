# Play Console updates for Google Play purchases in the app (play_billing)

Status: **draft for the owner**. Nothing here has been entered or submitted in Play Console.
The listing, content rating, Data safety and sign-in details were all last edited on
10 Dec 2026, when the app sold nothing (`website_only`). Since 11 Dec the app sells plans
through Google Play (`ANDROID_APP_PURCHASE_MODE=play_billing`), so these must change before
the next review. The owner makes and submits every change below.

## 1. Store listing: replace "Plans cannot be purchased in the app"

Store listings → Default store listing (and each translation). Replace the last paragraph
of the full description.

**en-US**
> You can buy many plans in the app with Google Play; each plan page shows the price from Google Play. Some plans are not available in the app yet. The app is available in English, Spanish, French and Arabic.

**es-ES**
> Puedes comprar muchos planes en la app con Google Play; la página de cada plan muestra el precio de Google Play. Algunos planes aún no están disponibles en la app. La app está disponible en inglés, español, francés y árabe.

**fr-FR**
> Vous pouvez acheter de nombreux forfaits dans l'application avec Google Play ; la page de chaque forfait affiche le prix de Google Play. Certains forfaits ne sont pas encore disponibles dans l'application. L'application est disponible en anglais, espagnol, français et arabe.

**ar**
> يمكنك شراء كثير من الباقات داخل التطبيق عبر Google Play، وتعرض صفحة كل باقة السعر من Google Play. بعض الباقات غير متاحة في التطبيق بعد. التطبيق متاح بالإنجليزية والإسبانية والفرنسية والعربية.

Optionally, in the DESTINATIONS section, add the following to the end of the sentence:
- en: "…, and buy a plan with Google Play."
- es: "…, y comprar un plan con Google Play."
- fr: "…, et acheter un forfait avec Google Play."
- ar: "…، وشراء باقة عبر Google Play."

The short descriptions and the feature graphic need no change. Do not name any other way to
pay, the website checkout, prices or discounts.

## 2. Content rating (IARC): new questionnaire

App content → Content ratings → Start new questionnaire. Same answers as before, except:
- "Does the app allow users to purchase digital goods?" → **Yes** (eSIM data plans through Google Play).

The age rating itself should not change. Google Play shows "In-app purchases" on the listing because the app has one-time products.

## 3. Data safety: re-check

App content → Data safety. Keep the earlier answers and confirm these:
- **Financial info → Purchase history: Yes, collected.** Required for buyers. Purposes: App functionality, Account management. The order, Play order ID and product are stored by Esimprove.
- **Financial info → Payment info: No.** Google Play collects the payment method; Esimprove never receives card or bank details in the app.
- **App activity → App interactions** and **Device or other IDs: Yes, optional.** These cover analytics with consent: Google Analytics 4 and PostHog. The PostHog key is live in production; the privacy policy names both.
- **Personal info → Email address: Yes.** It is also used for order and eSIM emails.

## 4. Sign-in details (reviewer instructions)

App content → Sign-in details → the "Reviewer account" entry. If its instructions say plans
cannot be bought in the app, replace that sentence with:

> Plans can be bought on a plan page with Google Play (for example Destinations → France → a plan). A test purchase with a license-tester account is recorded but held for review and not delivered unless PLAY_BILLING_ALLOW_TEST_PURCHASES is set on the server.

Do not put any password in this file.

## 5. Tester message

`TESTER_MESSAGE.md` still says "Plans cannot be bought in the app." Update it before sending
it to testers. Also tell testers that a purchase charges real money unless they are on the
license-tester list.

## 6. Google Play product titles

Product titles said "1 days". The site now writes "1 day"
(`lib/play-billing/catalog.ts`). After the website deploy, run the owner script
(`npm run play:check`, then the sync) to update the titles in Play.

Two products share the title "Vietnam 2 GB · 1 days eSIM": `esim_vn_2_daily` and
`esim_vn_2_daily_1mbps_nonhkip`. The second is a variant whose name doesn't show the
difference. Decide how the supplier's variants should be named (for example a speed note)
before relying on the title alone.
