import type { ReactNode } from "react";
import { AppPart } from "@/components/app-part";

/**
 * Text with a neutral variant for the Android app.
 *
 * Both variants are in the HTML (inside <WebsiteFactsOnly> only `web` is, see
 * components/app-part.tsx). A normal browser shows `web` and never the
 * `app` span (it carries the `hidden` attribute). In a tab the Android app
 * opened while ANDROID_APP_PURCHASE_MODE is "website_only", the boot script
 * sets html[data-app-purchase="website_only"] before the first paint and
 * app/android-app.css swaps the two, so nothing flashes. Works in server and
 * client components.
 */
export function AppText({ web, app }: { web: ReactNode; app: ReactNode }) {
  return (
    <>
      <span data-app-web-text="">{web}</span>
      <span data-app-text="" hidden>
        <AppPart>{app}</AppPart>
      </span>
    </>
  );
}
