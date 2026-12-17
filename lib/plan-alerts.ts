import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { siteUrl } from "@/lib/config";
import { recordConsent, type ConsentPurpose } from "@/lib/consents";
import type { Database } from "@/lib/db/client";
import { esims, notifications, orderItems, orders, userConsents, userPreferences, users } from "@/lib/db/schema";
import { sendTransactionalEmail } from "@/lib/email-notices";
import { absoluteLocalizedUrl, resolveLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { createTranslator } from "@/lib/i18n/translate";
import { supplierOrderingEnabled } from "@/lib/integrations/supplier";
import { ESIM_ACCESS_PROVIDER_KEY, esimAccessCredentials } from "@/lib/integrations/supplier/esimaccess";
import { fetchEsimAccessUsage, type EsimAccessUsage } from "@/lib/integrations/supplier/esimaccess-orders";
import { checkRateLimit } from "@/lib/rate-limit";

/**
 * "Data running low" and "plan ending soon" emails. Off until the customer
 * switches them on (Account tab in the app). The choice is a consent record,
 * so it has a history and goes away when the account is deleted. The app has
 * no push notifications.
 */
export const PLAN_ALERTS = ["low_data", "plan_ending"] as const;
export type PlanAlert = (typeof PLAN_ALERTS)[number];

const PURPOSE = {
  low_data: "low_data_alerts",
  plan_ending: "plan_ending_alerts",
} as const satisfies Record<PlanAlert, ConsentPurpose>;
const VERSION = "1";

/** Alert when 80% of the data is used. */
export const LOW_DATA_SHARE = 0.8;
/** Alert when the plan ends within a day. */
export const ENDING_WINDOW_MS = 24 * 60 * 60 * 1000;
const RUN_EVERY_SECONDS = 60 * 60;
const MAX_ESIMS_PER_RUN = 40;
const TIME_BUDGET_MS = 10_000;
/** 180 days to activate plus the longest plans. */
const LOOKBACK_MS = 400 * 24 * 60 * 60 * 1000;

export type PlanAlertChoices = Record<PlanAlert, boolean>;

export async function getPlanAlertChoices(db: Database, userId: string): Promise<PlanAlertChoices> {
  const rows = await db
    .select({ purpose: userConsents.purpose, accepted: userConsents.accepted })
    .from(userConsents)
    .where(and(eq(userConsents.userId, userId), inArray(userConsents.purpose, Object.values(PURPOSE))));
  const on = (alert: PlanAlert) => rows.some((row) => row.purpose === PURPOSE[alert] && row.accepted);
  return { low_data: on("low_data"), plan_ending: on("plan_ending") };
}

export async function setPlanAlertChoice(
  db: Database,
  userId: string,
  alert: PlanAlert,
  accepted: boolean,
  meta: { ipHash?: string | null; userAgent?: string | null } = {},
): Promise<void> {
  await recordConsent(db, { userId, purpose: PURPOSE[alert], version: VERSION, accepted, surface: "app_account", ...meta });
}

/** Which alerts an eSIM's current state calls for. */
export function dueAlerts(usage: EsimAccessUsage, now: Date): PlanAlert[] {
  if (!usage.inUse) return [];
  const due: PlanAlert[] = [];
  // A daily plan refills every day, so "running low" is only for a fixed total.
  if (usage.totalPlan && usage.totalBytes > 0 && usage.usedBytes / usage.totalBytes >= LOW_DATA_SHARE) due.push("low_data");
  const left = usage.expiresAt ? usage.expiresAt.getTime() - now.getTime() : -1;
  // A one-day plan is always "ending within a day": no alert.
  if (left > 0 && left <= ENDING_WINDOW_MS && (usage.durationDays ?? 2) >= 2) due.push("plan_ending");
  return due;
}

export interface PlanAlertsResult {
  ran: boolean;
  checked: number;
  sent: number;
  failed: number;
}

export async function runPlanAlerts(
  db: Database,
  options: { lookup?: (supplierEsimId: string) => Promise<EsimAccessUsage | null>; now?: Date } = {},
): Promise<PlanAlertsResult> {
  const result: PlanAlertsResult = { ran: false, checked: 0, sent: 0, failed: 0 };
  let lookup = options.lookup;
  if (!lookup) {
    const credentials = esimAccessCredentials();
    if (!credentials || !supplierOrderingEnabled(ESIM_ACCESS_PROVIDER_KEY)) return result;
    lookup = (id) => fetchEsimAccessUsage(id, { credentials, timeoutMs: 5_000 });
  }
  // The jobs run every minute; the supplier's numbers change every 2-3 hours.
  if (!(await checkRateLimit(db, "job:plan-alerts", 1, RUN_EVERY_SECONDS)).allowed) return result;
  result.ran = true;

  const now = options.now ?? new Date();
  const rows = await db
    .selectDistinct({
      esimId: esims.id,
      supplierEsimId: esims.supplierEsimId,
      planName: orderItems.planName,
      orderId: orders.id,
      orderNumber: orders.orderNumber,
      userId: users.id,
      email: users.email,
      locale: userPreferences.locale,
      turn: sql<number>`random()`,
    })
    .from(esims)
    .innerJoin(orderItems, eq(orderItems.id, esims.orderItemId))
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(users, eq(users.id, orders.userId))
    .leftJoin(userPreferences, eq(userPreferences.userId, users.id))
    .where(
      and(
        eq(esims.supplierKey, ESIM_ACCESS_PROVIDER_KEY),
        eq(orders.paymentStatus, "paid"),
        gt(esims.createdAt, new Date(now.getTime() - LOOKBACK_MS)),
        // Only eSIMs with a switched-on alert that was not sent yet.
        sql`exists (
          select 1 from ${userConsents} c
          where c.user_id = ${users.id} and c.accepted
            and c.purpose in (${PURPOSE.low_data}, ${PURPOSE.plan_ending})
            and not exists (
              select 1 from ${notifications} n
              where n.id = 'alert:' || replace(c.purpose, '_alerts', '') || ':' || ${esims.id}
            )
        )`,
      ),
    )
    .orderBy(sql`9`)
    .limit(MAX_ESIMS_PER_RUN);

  const started = Date.now();
  for (const row of rows) {
    if (Date.now() - started > TIME_BUDGET_MS) break;
    let usage: EsimAccessUsage | null;
    try {
      usage = await lookup(row.supplierEsimId);
    } catch {
      result.failed += 1;
      continue;
    }
    result.checked += 1;
    if (!usage) continue;
    const choices = await getPlanAlertChoices(db, row.userId);
    for (const alert of dueAlerts(usage, now)) {
      if (!choices[alert]) continue;
      const locale = resolveLocale(row.locale ?? "en");
      const t = createTranslator(getDictionary(locale));
      const subject = t(`planAlert.${alert}.subject`);
      const body = t(`planAlert.${alert}.body`, { plan: row.planName, order: row.orderNumber });
      // The fixed id sends each alert once per eSIM, even if two runs overlap.
      const id = `alert:${alert}:${row.esimId}`;
      const claimed = await db
        .insert(notifications)
        .values({ id, userId: row.userId, type: `plan.${alert}`, title: subject, body, payload: { esimId: row.esimId } })
        .onConflictDoNothing()
        .returning({ id: notifications.id });
      if (claimed.length === 0) continue;
      const sent = await sendTransactionalEmail(db, {
        to: row.email,
        subject,
        text: [body, "", absoluteLocalizedUrl(`/portal/orders/${row.orderNumber}`, locale, siteUrl), "", t("planAlert.footer")].join("\n"),
        template: "account.notice",
        orderId: row.orderId,
      });
      if (sent.ok) result.sent += 1;
      else {
        // Try again on the next run.
        await db.delete(notifications).where(eq(notifications.id, id));
        result.failed += 1;
      }
    }
  }
  return result;
}
