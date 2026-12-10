# Phone screenshots (draft)

Taken on 2026-12-09 from the **local demo server only**: a production build of branch
`android-app`, run with `next start -p 3006` and `ANDROID_APP_PURCHASE_MODE=website_only`,
in the app context (`?source=android-app`). Viewport 400 × 800 CSS px. The demo catalogue
contains local demo data. No production page, production account or real order was used.

| File | Shows |
|---|---|
| `01-en-home-app-shortcuts.png` | Home inside the app: My eSIMs, Find an order, Install guide, Compatibility, Help, Delete account |
| `02-en-plan-details.png` | A plan's details (data, validity, coverage). No buy button inside the app |
| `03-en-install-guide-android.png` | The Android install guide |
| `04-en-compatibility-checker.png` | The phone compatibility checker |
| `05-en-my-esims-local-test-account.png` | My eSIMs for a **local test account** with no orders (shows "Test Android" and a `.test` email) |
| `06-ar-home-rtl.png` | Arabic home page, right-to-left |

Notes for the owner:

- Play accepts 320–3840 px sides with a ratio up to 2:1; these are 400 × 800 (exactly 2:1).
  They are small. For a sharper listing, retake them on a real phone (or the emulator) once a
  test build is installed, at 1080 × 1920 or similar.
- Use `05` only if you are comfortable showing a test account; otherwise upload 01–04 and 06
  (Play needs at least 2; this set gives 5 without it).
- Status bar and URL bar are not in these images: they are browser-pane captures of the
  page area, not device screenshots.

## Upload these: `play-9x16/`

Google Play requires phone screenshots in a 16:9 or 9:16 aspect ratio (each side 320 to 3,840 px).
The originals above are 400×800 (1:2), so Play would reject them. `play-9x16/` holds the same six
images with white side margins added (450×800, exactly 9:16; nothing stretched or cropped).
Upload 2 to 8 of those in Play Console → Store listings → Default store listing → Phone screenshots.
