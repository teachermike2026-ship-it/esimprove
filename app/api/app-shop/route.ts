import { androidPurchaseMode } from "@/lib/android-app";
import { buildAppShop } from "@/lib/app-shop";
import { getAppShopPlans, getDestinations } from "@/lib/catalog";
import { getDb } from "@/lib/db/client";
import { resolveLocale } from "@/lib/i18n/config";
import { withPlayUsd } from "@/lib/play-billing/usd-prices";

export const dynamic = "force-dynamic";

/** Catalogue for the Android app's Shop screen. Public data only; loaded only inside the app. */
export async function GET(request: Request) {
  const locale = resolveLocale(new URL(request.url).searchParams.get("lang"));
  const mode = androidPurchaseMode();
  try {
    const db = await getDb();
    const [destinations, plans] = await Promise.all([getDestinations(db), getAppShopPlans(db, mode === "play_billing")]);
    return Response.json(
      { destinations: withPlayUsd(buildAppShop(destinations, plans, locale, mode)) },
      // Same for every visitor (no cookies read): the phone keeps it 5 minutes and
      // Netlify's network 10 minutes, then serves the old copy while it refreshes,
      // so the Store opens without waiting for the database.
      {
        headers: {
          "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=86400",
          "X-Robots-Tag": "noindex",
        },
      },
    );
  } catch (error) {
    console.error("App shop catalogue could not be read", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
