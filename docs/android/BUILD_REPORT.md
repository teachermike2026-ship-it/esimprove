# ESIMPROVE Android (TWA): build report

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
