import { after, NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { siteUrl } from "@/lib/config";
import { androidPurchaseMode } from "@/lib/android-app";
import { getCurrentUser } from "@/lib/auth/session";
import { readBoundedText } from "@/lib/http/bounded-body";
import { REQUEST_RATE_LIMITS, checkRequestRateLimit } from "@/lib/rate-limit";
import { runOutboxAndJobs } from "@/lib/fulfillment";
import { createPlayBillingClient } from "@/lib/play-billing/google-api";
import {
  PlayPurchaseError,
  allowTestPurchasesFromEnv,
  verifyPlayPurchase,
} from "@/lib/play-billing/purchases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8 * 1024;
const noStore: Record<string, string> = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
};

function json(body: Record<string, unknown>, status: number, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...noStore, ...headers } });
}

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const host = new URL(origin).host;
    return host === request.headers.get("host") || host === new URL(siteUrl).host;
  } catch {
    return false;
  }
}

const ERROR_STATUS: Record<PlayPurchaseError["code"], number> = {
  invalid_request: 400,
  unknown_product: 404,
  plan_unavailable: 409,
  invalid_token: 400,
  product_mismatch: 400,
};

/**
 * POST { productId, purchaseToken } from the Android app after a Google Play
 * purchase (Payment Request API). The token is verified with the Play
 * Developer API before anything is recorded as paid; see
 * lib/play-billing/purchases.ts. Off (404) unless ANDROID_APP_PURCHASE_MODE is
 * play_billing; 503 while the service account is not configured.
 */
export async function POST(request: NextRequest) {
  if (androidPurchaseMode() !== "play_billing") return json({ ok: false, error: "not_found" }, 404);
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const client = createPlayBillingClient();
  if (!client) return json({ ok: false, error: "not_configured" }, 503);

  const db = await getDb();
  const limit = await checkRequestRateLimit(db, "playBillingVerify", request.headers);
  if (!limit.allowed) {
    return json({ ok: false, error: "rate_limited" }, 429, {
      "Retry-After": String(REQUEST_RATE_LIMITS.playBillingVerify.windowSeconds),
    });
  }

  const raw = await readBoundedText(request, MAX_BODY_BYTES);
  if (raw === null) return json({ ok: false, error: "too_large" }, 413);
  let body: { productId?: unknown; purchaseToken?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return json({ ok: false, error: "invalid_request" }, 400);
  }
  if (typeof body.productId !== "string" || typeof body.purchaseToken !== "string") {
    return json({ ok: false, error: "invalid_request" }, 400);
  }

  const user = await getCurrentUser();
  try {
    const result = await verifyPlayPurchase(
      db,
      {
        productId: body.productId,
        purchaseToken: body.purchaseToken,
        userId: user?.id ?? null,
        email: user?.email ?? null,
        name: user?.name ?? null,
      },
      { client, allowTestPurchases: allowTestPurchasesFromEnv(), runFulfillment: true },
    );
    if (result.status === "processing") {
      // Delivery is still running; the scheduled job retries and acknowledges.
      after(async () => {
        try {
          await runOutboxAndJobs(db);
        } catch {
          // The scheduled /api/jobs/run worker retries.
        }
      });
    }
    return json(
      {
        ok: true,
        status: result.status,
        orderNumber: result.orderNumber ?? null,
        accessToken: result.accessToken ?? null,
        acknowledged: result.acknowledged,
      },
      200,
    );
  } catch (error) {
    if (error instanceof PlayPurchaseError) {
      return json({ ok: false, error: error.code }, ERROR_STATUS[error.code]);
    }
    console.error("Google Play verification failed", error instanceof Error ? error.name : "unknown error");
    return json({ ok: false, error: "temporary_error" }, 502);
  }
}
