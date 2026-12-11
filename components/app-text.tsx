import type { ReactNode } from "react";

/**
 * Text with a neutral variant for the Android app.
 *
 * Both variants are in the HTML. A normal browser shows `web` and never the
 * `app` span (it carries the `hidden` attribute). In a tab the Android app
 * opened while ANDROID_APP_PURCHASE_MODE is "website_only", the boot script
 * sets html[data-app-purchase="website_only"] before the first paint and
 * app/android-app.css swaps the two, so nothing flashes. Works in server and
 * client components (no hooks).
 */
export function AppText({ web, app }: { web: ReactNode; app: ReactNode }) {
  return (
    <>
      <span data-app-web-text="">{web}</span>
      <span data-app-text="" hidden>
        {app}
      </span>
    </>
  );
}
