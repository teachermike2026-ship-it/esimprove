import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { flags, internalJobSecret } from "@/lib/config";
import { safeEqual } from "@/lib/crypto";
import { runOutboxAndJobs } from "@/lib/fulfillment";
import { recordAudit } from "@/lib/audit";
import { publishDueScheduledArticles } from "@/lib/blog-schedule";
import { blogArticlePath, loadAllBlogMeta } from "@/lib/blog-meta";
import { submitToIndexNow } from "@/lib/indexnow";
import { blogArticles } from "@/lib/db/schema";
import { inArray } from "drizzle-orm";
import { cleanupAnalytics } from "@/lib/retention";
import { runPlanAlerts } from "@/lib/plan-alerts";
import { startDailyDraft } from "@/lib/ai-agent/run";
import { dispatchAgentJob } from "@/lib/ai-agent/dispatch";
import { cleanupExpiredRateLimitCounters } from "@/lib/rate-limit";
import { monitorCryptoPayments } from "@/lib/payments/crypto/payment-service";
import { loadCryptoPaymentConfig } from "@/lib/payments/crypto/config";
import {
  claimEsimAccessSync,
  runEsimAccessCatalogSync,
} from "@/lib/supplier-catalog/esimaccess-sync";
import { ESIM_ACCESS_PROVIDER_KEY } from "@/lib/integrations/supplier/esimaccess";
import { recordProviderSyncJob } from "@/lib/operations";
import { androidPurchaseMode } from "@/lib/android-app";
import { createPlayBillingClient } from "@/lib/play-billing/google-api";
import { allowTestPurchasesFromEnv, runPlayBillingSweep } from "@/lib/play-billing/purchases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: NextRequest): boolean {
  const headerSecret = request.headers.get("x-internal-job-secret");
  const authorization = request.headers.get("authorization");
  const bearer = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  const provided = headerSecret ?? bearer;
  if (!provided) return false;
  return safeEqual(provided, internalJobSecret());
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await getDb();

    // Crypto verification is an independent server-side sweep. It must not be
    // skipped when no browser is open, and a missing configuration must not
    // break card fulfillment or the other scheduled jobs.
    let cryptoMonitor: Record<string, unknown> = { configured: false };
    const cryptoConfig = loadCryptoPaymentConfig();
    if (cryptoConfig) {
      try {
        cryptoMonitor = {
          ...(await monitorCryptoPayments(db, { config: cryptoConfig })),
          configured: true,
        };
      } catch (error) {
        console.error(
          "Crypto payment monitor failed",
          error instanceof Error ? error.name : "unknown error",
        );
        cryptoMonitor = { configured: true, error: "monitor_failed" };
      }
    }

    const result = await runOutboxAndJobs(db);
    // Google Play (Android app, play_billing only): acknowledge delivered
    // purchases, re-check pending ones and record refunds. Never blocks the rest.
    let playBilling: Record<string, unknown> = { enabled: false };
    if (androidPurchaseMode() === "play_billing") {
      const playClient = createPlayBillingClient();
      if (!playClient) {
        playBilling = { enabled: true, configured: false };
      } else {
        try {
          playBilling = {
            enabled: true,
            configured: true,
            ...(await runPlayBillingSweep(db, { client: playClient, allowTestPurchases: allowTestPurchasesFromEnv() })),
          };
        } catch (error) {
          console.error("Google Play sweep failed", error instanceof Error ? error.name : "unknown error");
          playBilling = { enabled: true, configured: true, error: "sweep_failed" };
        }
      }
    }
    // "Data running low" and "plan ending soon" emails, only for customers who
    // switched them on. At most once an hour, and never blocks the rest.
    let planAlerts: Record<string, unknown> = { ran: false };
    try {
      planAlerts = { ...(await runPlanAlerts(db)) };
    } catch (error) {
      console.error("Plan alerts failed", error instanceof Error ? error.name : "unknown error");
      planAlerts = { ran: false, error: "alerts_failed" };
    }
    const scheduled = await publishDueScheduledArticles(db);
    // Articles that just went live on schedule: tell Bing through IndexNow.
    if (scheduled.slugs.length > 0) {
      try {
        const meta = await loadAllBlogMeta(db);
        const rows = await db
          .select({ id: blogArticles.id, slug: blogArticles.slug })
          .from(blogArticles)
          .where(inArray(blogArticles.slug, scheduled.slugs));
        await submitToIndexNow([...rows.map((row) => blogArticlePath(row.slug, meta.get(row.id)?.lang ?? "en")), "/blog"]);
      } catch (error) {
        console.error("IndexNow after scheduled publish failed", error instanceof Error ? error.name : "unknown error");
      }
    }
    // AI Agent: one draft article a day, only when the admin switched it on.
    let dailyDraft = "not due";
    try {
      dailyDraft = await startDailyDraft(db, dispatchAgentJob);
    } catch (error) {
      console.error("Daily AI draft failed", error instanceof Error ? error.name : "unknown error");
      dailyDraft = "failed";
    }
    // Retention is owned by data_retention_settings (see lib/retention.ts), not
    // by an environment variable that can drift from the reviewed policy.
    const analyticsCleanup = await cleanupAnalytics(db);
    // Counter cleanup is best-effort: a failure must not roll back or block
    // order fulfilment. Only expired windows are removed.
    let rateLimitCountersDeleted = 0;
    try {
      rateLimitCountersDeleted = await cleanupExpiredRateLimitCounters(db);
    } catch (error) {
      console.error(
        "Rate limit counter cleanup failed",
        error instanceof Error ? error.name : "unknown error",
      );
    }
    // Daily eSIM Access catalog refresh (read-only package-list request),
    // only when explicitly enabled. It runs after payments and fulfillment so
    // it can never delay an order, and a claim makes sure only one run syncs.
    let catalogSync: Record<string, unknown> = { enabled: flags.catalogueSync };
    if (flags.catalogueSync) {
      try {
        if (await claimEsimAccessSync(db)) {
          const started = Date.now();
          const synced = await runEsimAccessCatalogSync(db);
          catalogSync = {
            enabled: true,
            ran: true,
            retrieved: synced.retrieved,
            created: synced.created,
            updated: synced.updated,
            archived: synced.archivedMissing + synced.archivedInvalid,
            ms: Date.now() - started,
          };
        } else {
          catalogSync = { enabled: true, ran: false };
        }
      } catch (error) {
        console.error("Catalog sync failed", error instanceof Error ? error.name : "unknown error");
        // Mark the claim failed so the next attempt waits for the back-off.
        await recordProviderSyncJob(db, {
          providerKey: ESIM_ACCESS_PROVIDER_KEY,
          status: "failed",
          details: { stage: "sync", error: error instanceof Error ? error.name : "unknown", at: new Date().toISOString() },
        }).catch(() => undefined);
        catalogSync = { enabled: true, ran: false, error: "sync_failed" };
      }
    }

    await recordAudit(db, {
      actorType: "system",
      action: "jobs.run.api",
      entityType: "fulfillment_job",
      entityId: "batch",
      metadata: {
        catalogSync,
        cryptoMonitor,
        playBilling,
        planAlerts,
        dailyDraft,
        outboxProcessed: result.outbox.processed,
        outboxFailed: result.outbox.failed,
        jobsProcessed: result.jobs.processed,
        jobsFailed: result.jobs.failed,
        scheduledArticlesPublished: scheduled.published,
        analyticsEventsDeleted: analyticsCleanup.events,
        analyticsSessionsDeleted: analyticsCleanup.sessions,
        analyticsVisitorsDeleted: analyticsCleanup.visitors,
        analyticsRetentionDays: {
          events: analyticsCleanup.policy.eventsDays,
          aggregates: analyticsCleanup.policy.aggregatesDays,
        },
        analyticsCleanupEnabled: {
          events: analyticsCleanup.policy.eventsEnabled,
          aggregates: analyticsCleanup.policy.aggregatesEnabled,
        },
        rateLimitCountersDeleted,
      },
    });
    return NextResponse.json({
      ok: true,
      ...result,
      cryptoMonitor,
      playBilling,
      scheduledArticlesPublished: scheduled.published,
      analyticsCleanup,
      rateLimitCountersDeleted,
    });
  } catch (error) {
    console.error("Job run failed", error instanceof Error ? error.name : "unknown error");
    return NextResponse.json({ error: "Job run failed" }, { status: 500 });
  }
}
