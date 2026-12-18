/**
 * Android app: a signed-in customer's eSIMs (My eSIMs tab) and the numbers on
 * the Profile tab. Read only; nothing secret (no activation code) leaves here.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { destinations, esims, orderItems, orders, plans } from "@/lib/db/schema";
import { RECEIPT_PAYMENT_STATUSES } from "@/lib/receipts";

export interface AppEsim {
  id: string;
  planName: string;
  dataMb: number;
  validityDays: number;
  countryCode: string | null;
  status: string;
  activatedAt: Date | null;
  expiresAt: Date | null;
}

export async function listAppEsims(db: Database, userId: string): Promise<AppEsim[]> {
  const rows = await db
    .select({
      id: esims.id,
      planName: orderItems.planName,
      dataMb: orderItems.dataMb,
      validityDays: orderItems.validityDays,
      countryCode: destinations.countryCode,
      status: esims.status,
      activatedAt: esims.activatedAt,
      expiresAt: esims.expiresAt,
    })
    .from(esims)
    .innerJoin(orderItems, eq(esims.orderItemId, orderItems.id))
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .leftJoin(plans, eq(orderItems.planId, plans.id))
    .leftJoin(destinations, eq(plans.destinationId, destinations.id))
    .where(and(eq(orders.userId, userId), inArray(orders.paymentStatus, [...RECEIPT_PAYMENT_STATUSES])))
    .orderBy(desc(esims.createdAt));
  return rows;
}

export interface AppStats {
  esims: number;
  countries: number;
  gigabytes: number;
}

/** eSIMs bought, different destinations, and GB bought, from paid orders only. */
export async function appStats(db: Database, userId: string): Promise<AppStats> {
  const rows = await db
    .select({ quantity: orderItems.quantity, dataMb: orderItems.dataMb, countryCode: destinations.countryCode })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .leftJoin(plans, eq(orderItems.planId, plans.id))
    .leftJoin(destinations, eq(plans.destinationId, destinations.id))
    .where(and(eq(orders.userId, userId), inArray(orders.paymentStatus, [...RECEIPT_PAYMENT_STATUSES])));
  return summarizeStats(rows);
}

export function summarizeStats(
  rows: readonly { quantity: number; dataMb: number | null; countryCode: string | null }[],
): AppStats {
  let count = 0;
  let megabytes = 0;
  const countries = new Set<string>();
  for (const row of rows) {
    count += row.quantity;
    // Unlimited plans store no fixed amount; they are not counted as GB.
    if (row.dataMb && row.dataMb > 0) megabytes += row.dataMb * row.quantity;
    if (row.countryCode) countries.add(row.countryCode);
  }
  return { esims: count, countries: countries.size, gigabytes: Math.round(megabytes / 1024) };
}

/** Days left before an active eSIM ends, and how much of its time is used (0 to 1). */
export function esimTime(esim: Pick<AppEsim, "activatedAt" | "expiresAt" | "validityDays">, now = new Date()) {
  if (!esim.expiresAt) return null;
  const end = esim.expiresAt.getTime();
  const start = esim.activatedAt?.getTime() ?? end - esim.validityDays * 86_400_000;
  const total = Math.max(end - start, 1);
  const left = Math.max(0, end - now.getTime());
  return { daysLeft: Math.ceil(left / 86_400_000), used: Math.min(1, Math.max(0, 1 - left / total)) };
}
