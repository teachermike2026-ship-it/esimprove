import { isPlanSoldInApp } from "@/lib/play-billing/app-listing";

export { isPlanSoldInApp };

/**
 * Text of the button on a plan card: "Buy now" on the website. Inside the
 * Android app, only plans in the Google Play list say "Buy now"; the others keep
 * "Details", and their plan page says they are not available in the app yet.
 * App-only text uses [data-app-only] / [data-web-only] (app/android-app-simple.css).
 */
export function PlanBuyLabel({ slug, buyNow, details }: { slug: string; buyNow: string; details: string }) {
  if (isPlanSoldInApp(slug)) return <span data-plan-buy="">{buyNow}</span>;
  return (
    <>
      <span data-web-only="" data-plan-buy="">
        {buyNow}
      </span>
      <span data-app-only="inline" hidden data-plan-details="">
        {details}
      </span>
    </>
  );
}
