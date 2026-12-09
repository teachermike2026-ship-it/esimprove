# After the first upload: make the app open full-screen (Digital Asset Links)

Status: **instructions only**. No fingerprint has been inserted anywhere. The TWA is **not
verified** until every check in step 5 passes on a build installed from Google Play.

Why: Play re-signs your app with its **app signing key**. Chrome opens the app full-screen only
when https://esimprove.com/.well-known/assetlinks.json lists `com.esimprove.app` with **that**
key's SHA-256 fingerprint. Until then the app works, but shows a URL bar.

## 1. Get the Play App Signing SHA-256

1. Upload the first signed AAB to a testing track (Closed testing). Play App Signing is set up
   with that first upload.
2. Play Console → your app → **Test and release → App integrity → Play app signing** (older
   layouts: **Release → Setup → App signing**). Guide:
   https://support.google.com/googleplay/android-developer/answer/9842756
3. In **App signing key certificate**, copy the **SHA-256 certificate fingerprint**
   (format `AB:CD:…`, 32 pairs). If Play lists more than one SHA-256 for app signing, copy each.
4. Do **not** use the **Upload key certificate** SHA-256, the debug key or any other value.

## 2. Exact code change (owner pastes the value, or asks the agent to with that value)

`lib/android-app.ts`: replace

```ts
export const PLAY_APP_SIGNING_SHA256_FINGERPRINTS: readonly string[] = [];
```

with

```ts
export const PLAY_APP_SIGNING_SHA256_FINGERPRINTS: readonly string[] = [
  "<PASTE THE PLAY APP SIGNING SHA-256 HERE>",
];
```

`tests/android-app.test.ts`, in `it("ships no fingerprint in the committed config …")`, the
line `expect(PLAY_APP_SIGNING_SHA256_FINGERPRINTS).toEqual([]);` documents the current
"no fingerprint yet" state and will fail on purpose. Replace that test with one that checks the
real value:

```ts
  it("ships the Play App Signing fingerprint from Play Console", () => {
    expect(PLAY_APP_SIGNING_SHA256_FINGERPRINTS.length).toBeGreaterThan(0);
    expect(validFingerprints(PLAY_APP_SIGNING_SHA256_FINGERPRINTS)).toEqual([
      ...PLAY_APP_SIGNING_SHA256_FINGERPRINTS,
    ]);
    expect(ANDROID_PACKAGE_NAME).toBe("com.esimprove.app");
  });
```

and change `it("serves an empty statement list until a real fingerprint is configured")` to
expect `X-Asset-Links-Status: configured` and this body:

```ts
    expect(await response.json()).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.esimprove.app",
          sha256_cert_fingerprints: [...PLAY_APP_SIGNING_SHA256_FINGERPRINTS],
        },
      },
    ]);
```

Then run, from the repository root:

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

## 3. Redeploy

1. Commit on a branch, push, open a PR, and let Netlify build a **deploy preview**.
2. On the preview, check
   `https://<preview-host>/.well-known/assetlinks.json` returns your fingerprint (step 4).
3. Merge and let Netlify deploy production. No Netlify setting needs to change.

## 4. Verify the live file

```powershell
curl.exe -s -D - https://esimprove.com/.well-known/assetlinks.json
```

Expect `200`, `Content-Type: application/json`, `X-Asset-Links-Status: configured`, and the
JSON above. Then ask Google's own resolver:

```
https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://esimprove.com&relation=delegate_permission/common.handle_all_urls
```

It must list `com.esimprove.app` with the same SHA-256. The file is cached for up to 5 minutes
(`Cache-Control: max-age=300`) and Google may cache longer, so allow time.

## 5. Install from the test track and check the address bar

1. On a real Android phone, open the closed-test opt-in link with a tester account, then
   **Download it on Google Play**. Do **not** sideload an APK for this check: a sideloaded build
   is signed with a different key.
2. If an older test build was installed, uninstall it first, and clear Chrome's data for
   esimprove.com if you had used the local verification switch (see `android/README.md` §3,
   and remove `/data/local/tmp/chrome-command-line`).
3. Open **Esimprove**. Expected: no URL bar, the status bar in the app's colour, and
   https://esimprove.com content full-screen.
4. If the URL bar is still there: re-check steps 1 and 4 (wrong key, typo, cache), wait a few
   minutes, force-stop the app and Chrome, and open it again.

Only when step 5 shows no URL bar on a Play-installed build can the TWA be called verified.
