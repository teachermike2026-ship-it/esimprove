# Esimprove Android app (Trusted Web Activity)

This folder is the Android app for https://esimprove.com. It is a **Trusted Web Activity**
(TWA) generated with [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap): a small
Android shell that opens the live website full-screen in Chrome. The website and its backend
are not duplicated, and the app contains no payment code.

| Item | Value |
|---|---|
| Package id (applicationId) | `com.esimprove.app`. **It can never change after the first Play release.** |
| Configuration | `twa-manifest.json` (source of truth for `bubblewrap update`) |
| Start URL | `https://esimprove.com/?source=android-app` |
| Generated with | `@bubblewrap/cli` / `@bubblewrap/core` **1.28.1** |
| Target / compile SDK | 36 (Android 16), from the Bubblewrap 1.28.1 template |
| Notifications | off (no `POST_NOTIFICATIONS` permission) |
| Fallback without verification | Custom Tab |

**"The APK builds" and "the TWA is verified" are different things.** A build only proves the
Android project compiles. The app runs **without a URL bar** only after Android verifies
Digital Asset Links. That needs `https://esimprove.com/.well-known/assetlinks.json` to be
live and to list `com.esimprove.app` with the SHA-256 fingerprint of the key that signed the
installed app. Until then the app opens the site in a Custom Tab with a URL bar.

---

## 0. One-time setup on your computer

What this repository machine lacked (so nothing was built here): **JDK 17** and the
**Android SDK**. Bubblewrap can install both for you.

1. Install Node.js 20 or newer.
2. Install the Bubblewrap CLI (same version the project was generated with):

   ```powershell
   npm install -g @bubblewrap/cli@1.28.1
   ```

3. Run any Bubblewrap command once, for example `bubblewrap doctor`. On first run it asks
   whether to download JDK 17 (Eclipse Temurin) and the Android command-line tools. Answer
   **Yes** to both and accept the Android SDK licence when asked. If you already have them,
   point Bubblewrap at them instead:

   ```powershell
   bubblewrap updateConfig --jdkPath="C:\Program Files\Eclipse Adoptium\jdk-17.0.11.9-hotspot" --androidSdkPath="C:\Users\YOU\AppData\Local\Android\Sdk"
   ```

4. Check the setup:

   ```powershell
   bubblewrap doctor
   ```

5. To install on a phone over USB: enable **Developer options → USB debugging** on the
   phone, connect it and accept the prompt. `adb` comes with the Android SDK
   (`platform-tools`).

## 1. Prerequisite on the website

`bubblewrap update` and `bubblewrap build` read the web manifest and icons from the
**live** site:

- `https://esimprove.com/manifest.webmanifest`
- `https://esimprove.com/icons/icon-512.png` and `https://esimprove.com/icons/maskable-512.png`

They exist only after the `android-app` branch is merged and deployed. Before that, the
committed project in this folder already contains the generated icons, so a build works
without them.

## 2. Create the upload key (once)

Google Play uses **Play App Signing**: Google holds the key that signs what users download.
You sign uploads with your own **upload key**.

Keep the keystore **outside the repository and outside every worktree**, for example in a
folder of its own on a drive that is backed up (`E:\android-keys\` below), plus a copy in your
password manager. `keytool` prompts for both passwords; type them yourself and never paste
them into a script or a chat.

```powershell
New-Item -ItemType Directory -Force E:\android-keys
& "E:\android-dev\jdk\jdk-17.0.21.1+2\bin\keytool.exe" -genkeypair -v -keystore "E:\android-keys\esimprove-upload.jks" -alias esimprove-upload -keyalg RSA -keysize 2048 -validity 10000
```

(`keytool` is in the JDK's `bin` folder; adjust the path if your JDK lives elsewhere.)
`twa-manifest.json` still names `./android.keystore`; that file must **not** exist inside the
repository. Point every build at the real file with `--signingKeyPath` instead (section 4).

**Where to keep the key and passwords. They are never committed:**

- The keystore lives outside the repo. As a safety net `*.keystore`, `*.jks`,
  `keystore.properties`, APK, AAB and build outputs are git-ignored anyway; check with
  `git status` that none of them ever appears.
- Store the keystore file **and** both passwords in a password manager (as an attached file
  plus secure notes), and keep a second offline backup (for example an encrypted USB drive).
- If the upload key is lost, Play Console lets you request an upload-key reset, but that
  takes time. The Play app-signing key itself stays with Google.
- Never put passwords in `twa-manifest.json`, scripts or CI logs. Either let Bubblewrap
  prompt for them, or set them only in the current shell session:

  ```powershell
  $env:BUBBLEWRAP_KEYSTORE_PASSWORD = "<paste from password manager>"
  $env:BUBBLEWRAP_KEY_PASSWORD = "<paste from password manager>"
  ```

  (type these into the terminal yourself; they are not saved to any file) and remove them
  afterwards with `Remove-Item Env:BUBBLEWRAP_KEYSTORE_PASSWORD, Env:BUBBLEWRAP_KEY_PASSWORD`.

## 3. Build a debug-style APK and install it on a phone

```powershell
cd android
bubblewrap build --signingKeyPath="E:\android-keys\esimprove-upload.jks" --signingKeyAlias=esimprove-upload
```

This signs with your upload key and writes:

- `app-release-signed.apk` (for installing directly on a phone)
- `app-release-bundle.aab` (for Google Play)

Install the APK on a USB-connected phone:

```powershell
bubblewrap install
```

or, equivalently, `adb install -r app-release-signed.apk`.

A sideloaded build (debug key or upload key) **shows a URL bar**. Digital Asset Links only
lists the Play App Signing key, so this is expected and not a bug. **Never** add a debug or
upload-key fingerprint to the website to hide it.

To preview full-screen behaviour on your own test phone only, use Chrome's local TWA testing
switch (a local test; it proves nothing about verification):

1. On the phone open `chrome://flags`, enable **Enable command line on non-rooted devices**,
   and restart Chrome.
2. From the computer:

   ```powershell
   adb shell "echo '_ --disable-digital-asset-link-verification-for-url=\"https://esimprove.com\"' > /data/local/tmp/chrome-command-line"
   ```

3. Force-stop Chrome, open the app. Undo with `adb shell rm /data/local/tmp/chrome-command-line`
   and turn the flag off again.

Reference: https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide

### Build validation without signing (CI or quick check)

```powershell
cd android
.\gradlew.bat assembleRelease bundleRelease
```

On macOS or Linux use `./gradlew assembleRelease bundleRelease`. This compiles the project
with Gradle 8.11.1 (downloaded by the wrapper) and produces **unsigned** outputs under
`app/build/outputs/`. Success here means "the project builds", nothing more. Bubblewrap's
own equivalent is `bubblewrap build --skipSigning`.

## 4. Build the signed release AAB for Google Play

1. Bump the version (every upload needs a higher `appVersionCode`):

   ```powershell
   cd android
   bubblewrap update --appVersionName=1.0.1
   ```

   (`update` raises `appVersionCode` by one and regenerates the project from
   `twa-manifest.json`.) For the very first upload keep `1` / `1.0.0` and skip this step.
2. Build:

   ```powershell
   bubblewrap build --signingKeyPath="E:\android-keys\esimprove-upload.jks" --signingKeyAlias=esimprove-upload
   ```

3. Upload `app-release-bundle.aab` in Play Console (start with **Internal testing**).

## 5. Digital Asset Links (TWA verification)

The website serves `/.well-known/assetlinks.json` from `lib/android-app.ts`. It is **empty
(`[]`) on purpose** until real fingerprints exist. A placeholder is never published.

1. In Play Console, open your app → **Play app signing**. Google's guide for finding it:
   https://support.google.com/googleplay/android-developer/answer/9842756
2. In the **App signing key** section, copy the **SHA-256** certificate fingerprint. For
   new apps Google may show several fingerprints (for example a classical key and a
   post-quantum key); copy every SHA-256 value it tells you to use for Digital Asset Links.
3. Put **only** those Play App Signing fingerprint(s) in `PLAY_APP_SIGNING_SHA256_FINGERPRINTS`
   in `lib/android-app.ts` (format `AB:CD:…`, 32 pairs), update the test in
   `tests/android-app.test.ts`, commit, open a PR and deploy. Never add a debug,
   upload-key or placeholder fingerprint. (`ANDROID_SHA256_CERT_FINGERPRINTS` in the
   hosting environment is read too, but is meant for the same Play value only.)
   Malformed values are ignored.
4. Check the live file and Google's verifier:

   ```powershell
   curl.exe -s https://esimprove.com/.well-known/assetlinks.json
   ```

   Then open
   `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://esimprove.com&relation=delegate_permission/common.handle_all_urls`
   in a browser. It must list `com.esimprove.app` with your fingerprint.
5. Install the Play-distributed build (from the internal testing track) and confirm there
   is no URL bar. **Only then is the TWA verified.**

`bubblewrap fingerprint add <SHA-256>` and `bubblewrap fingerprint generateAssetLinks` also
exist. Here the website's route is the published source, so update `lib/android-app.ts`
rather than uploading a file by hand.

## 6. Updating the app later

Most changes need **no app update**: the app shows the live website, so deploying the site
updates the app immediately.

Rebuild and upload a new AAB only when the shell changes: name, icons, colours, start URL,
shortcuts, or a new Bubblewrap template (for example a new target-SDK requirement):

```powershell
npm install -g @bubblewrap/cli@latest
cd android
bubblewrap merge          # optional: pull name/colours/shortcuts from the live web manifest
bubblewrap update --appVersionName=1.0.2
bubblewrap build
```

Then upload `app-release-bundle.aab` to Play Console and commit the changed project files
(never the keystore or the AAB).

## 7. Files in this folder

- `twa-manifest.json`: the configuration Bubblewrap regenerates the project from. Edit it
  rather than the generated Gradle or Android files.
- `app/`, `build.gradle`, `settings.gradle`, `gradle/`, `gradlew*`: the generated Android
  project (Bubblewrap 1.28.1 template).
- `app/src/main/res/mipmap-*`, `drawable-*`: launcher, adaptive, splash and shortcut icons
  generated from `public/icons/*` on the website.

## 8. Before the first Play submission (owner checklist)

See `docs/android/AUDIT.md` and the final hand-over for the full list. In short: Play
Console account and app entry, closed testing with at least 12 testers for 14 days (new
personal accounts), store listing and screenshots, Data safety form, account-deletion URL
`https://esimprove.com/delete-account`, privacy policy URL
`https://esimprove.com/legal/privacy`, the payments decision in
`docs/android/PAYMENTS_OPEN_QUESTION.md`, then the Play app-signing fingerprint in
`lib/android-app.ts`.
