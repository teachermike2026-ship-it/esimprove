/**
 * Read-only list of a customer's delivered eSIMs for the "My eSIMs" page.
 * Only stored data is used: live data usage is not fetched from the supplier
 * (that integration does not exist yet), and no activation secret is read.
 */
import { desc, eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { esims, orderItems, orders } from "@/lib/db/schema";
import { deliveredOrderItemIds } from "@/lib/esim-activation";

export interface MyEsim {
  id: string;
  orderNumber: string;
  planName: string;
  dataMb: number;
  validityDays: number;
  status: string;
  activatedAt: Date | null;
  expiresAt: Date | null;
}

export async function listEsimsForUser(db: Database, userId: string): Promise<MyEsim[]> {
  const rows = await db
    .select({
      id: esims.id,
      orderItemId: esims.orderItemId,
      orderNumber: orders.orderNumber,
      planName: orderItems.planName,
      dataMb: orderItems.dataMb,
      validityDays: orderItems.validityDays,
      status: esims.status,
      activatedAt: esims.activatedAt,
      expiresAt: esims.expiresAt,
    })
    .from(esims)
    .innerJoin(orderItems, eq(esims.orderItemId, orderItems.id))
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(eq(orders.userId, userId))
    .orderBy(desc(esims.createdAt))
    .limit(50);
  if (rows.length === 0) return [];
  const delivered = await deliveredOrderItemIds(db, [...new Set(rows.map((row) => row.orderItemId))]);
  return rows
    .filter((row) => delivered.has(row.orderItemId))
    .map((row) => ({
      id: row.id,
      orderNumber: row.orderNumber,
      planName: row.planName,
      dataMb: row.dataMb,
      validityDays: row.validityDays,
      status: row.status,
      activatedAt: row.activatedAt,
      expiresAt: row.expiresAt,
    }));
}

/**
 * Whole days of plan validity left (rounded up), 0 once used up, null when the
 * plan has not started. Counted from the recorded activation time plus the
 * plan's validity. The stored `expiresAt` is not used: for an unused eSIM the
 * supplier's expiry is the deadline to activate, not the end of the plan.
 */
export function daysLeft(
  esim: Pick<MyEsim, "activatedAt" | "validityDays">,
  now = new Date(),
): number | null {
  if (!esim.activatedAt) return null;
  const end = esim.activatedAt.getTime() + esim.validityDays * 86_400_000;
  const ms = end - now.getTime();
  if (!Number.isFinite(ms)) return null;
  return ms <= 0 ? 0 : Math.ceil(ms / 86_400_000);
}
