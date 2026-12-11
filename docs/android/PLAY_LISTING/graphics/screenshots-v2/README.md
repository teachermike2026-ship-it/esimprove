# Play phone screenshots v2 (draft)

1080 × 1920 PNG (9:16), 6 per language: `en/`, `es/`, `fr/`, `ar/` (Arabic is right-to-left).
`contact-sheet.png` shows all 24 at once.

**Status:** 05 and 06 hold real screens in all 4 languages. 01–04 still show the grey
"REAL APP SCREENSHOT goes here" placeholder: do not upload those to Play.

### How 05 and 06 were captured (2026-12-11)

From the live site esimprove.com in the Claude built-in browser, app mode
(`?source=android-app`, so `data-android-app=1`, purchase mode `website_only`), viewport
412 × 595 CSS px. Captures are 412 × 595 px (1×); the frame scales them to fill the screen,
so they are slightly soft. 06 has "Samsung" chosen in the brand list (not submitted).
Pages: `/<lang>/guides/install-android`, `/<lang>/compatibility`.

Not captured, because the live app-mode pages show prices or counts:
01 home ("244 destinations", "3435 plan options", plan prices in the hero picture),
02 destinations ("From $3.09" on every card), 03 France ("From $2.09", "$2.09 to $49.09").
04 was skipped on request.

## How they are made

`build-screenshots-v2.mjs` draws everything as vector shapes: sky gradient, clouds, plane,
globe, a generic skyline and a plain Android-style phone (even bezels, no notch, no camera).
The only image used is the repo's own logo, `public/brand/esimprove-mark.svg`. No photos,
no third-party logos, no prices, no destination counts.

```
node docs/android/PLAY_LISTING/graphics/screenshots-v2/build-screenshots-v2.mjs <repo-root> [folder with node_modules/sharp]
```

Set `LOCALES=en` (or `en,ar`, …) to build only some languages.

## Real screens to add (after the deploy)

Take them on the Android phone, in the installed Esimprove app (1.1.0, from Play), signed in
to Play with the license-tester account. Use the phone's own screenshot (Power + Volume down),
portrait, at the phone's normal resolution. Take each one 4 times: with the app in English,
Español, Français and العربية.

Save as `source/<locale>/<NN>.png` (for example `source/en/01.png`, `source/ar/04.png`) and
re-run the script. The top of each screenshot is shown; the bottom ~30 % is cut by the frame.

| NN | Headline | Screen |
|---|---|---|
| 01 | Stay Online Instantly with eSIM | App home (top of the page) |
| 02 | Popular Destinations | Destinations list (`/destinations`) |
| 03 | Compare Plans | A destination page with its plans listed, e.g. France |
| 04 | Pay with Google Play | A plan page (e.g. France 3 GB · 30 days) scrolled so the Google Play price and the "Buy with Google Play" button show. Not the Google payment sheet: it says "Test card" for testers |
| 05 | Your eSIM, Ready to Install | The Android install guide (`/guides`, Android). Not a real order's QR code: a QR is a live activation code |
| 06 | Check Device Compatibility | The compatibility checker (`/compatibility`) |

Do not capture: personal email addresses, order numbers, QR codes or activation codes,
notifications in the status bar.
