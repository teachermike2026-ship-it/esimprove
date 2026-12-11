import { and, desc, eq, gte, inArray } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { orderEvents, orderItems, orders, outboxEvents, payments, plans, webhookEvents } from "@/lib/db/schema";
import { sha256Hex } from "@/lib/crypto";
import { generateOrderNumber, newId } from "@/lib/ids";
import { calculateTotals } from "@/lib/pricing";
import { createOrderAccessToken } from "@/lib/orders";
import { isUniqueViolation } from "@/lib/payments";
import { runOutboxAndJobs } from "@/lib/fulfillment";
import { alertAdmin } from "@/lib/admin-alerts";
import { demoMode } from "@/lib/config";
import { PlayApiError, type PlayBillingClient, type PlayProductPurchase } from "@/lib/play-billing/google-api";
import { planSlugForProductId } from "@/lib/play-billing/products";

interface PlayProductRef {
  productId: string;
  planSlug: string;
}

/**
 * Google Play purchases for the Android app (ANDROID_APP_PURCHASE_MODE =
 * play_billing).
 *
 * Safety rules:
 * - The purchase token from the app is never trusted on its own: every state
 *   change starts from the Play Developer API's answer for that token.
 * - Only purchaseState 0 ("purchased") marks an order paid and queues the
 *   existing fulfillment (outbox -> supplier -> eSIM). Pending (2) waits;
 *   cancelled (1) never delivers.
 * - Idempotent: one order per token (orders.idempotency_key = "gplay:" +
 *   sha256(token)), one payment per token (unique provider + token), and the
 *   paid transition is claimed once in webhook_events ("purchase:" + hash), so
 *   the same token can never deliver twice, even with concurrent requests.
 * - The purchase is acknowledged (and consumed, so the plan can be bought
 *   again) only after the eSIM is delivered. If delivery fails it is not
 *   acknowledged, and Google refunds it automatically after 3 days.
 * - Google Play test purchases (license testers) are held for review and not
 *   delivered unless PLAY_BILLING_ALLOW_TEST_PURCHASES=true, so tests never
 *   spend supplier balance by accident.
 */

export const PLAY_PROVIDER = "google_play";
const GUEST_ACCESS_DAYS = 365;
const ACCOUNT_ACCESS_DAYS = 30;
const TOKEN_PATTERN = /^[A-Za-z0-9._:-]{10,4096}$/;

export type PlayPurchaseErrorCode =
  | "invalid_request"
  | "unknown_product"
  | "plan_unavailable"
  | "invalid_token"
  | "product_mismatch";

export class PlayPurchaseError extends Error {
  constructor(
    readonly code: PlayPurchaseErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PlayPurchaseError";
  }
}

export type PlayPurchaseStatus = "delivered" | "processing" | "pending" | "cancelled" | "review";

export interface PlayPurchaseResult {
  status: PlayPurchaseStatus;
  orderId?: string;
  orderNumber?: string;
  /** Order access token for /checkout/success (guests have no account). */
  accessToken?: string;
  /** True when this token had already been recorded as paid. */
  duplicate: boolean;
  acknowledged: boolean;
}

export interface VerifyPlayPurchaseInput {
  productId: string;
  purchaseToken: string;
  userId?: string | null;
  email?: string | null;
  name?: string | null;
}

export interface PlayDeps {
  client: PlayBillingClient;
  /** Product ID -> plan slug (default: the rule in lib/play-billing/products.ts). */
  resolvePlanSlug?: (productId: string) => string | null;
  allowTestPurchases?: boolean;
  /** Run fulfillment inline after a newly paid purchase (default true). */
  runFulfillment?: boolean;
}

export function allowTestPurchasesFromEnv(env: Record<string, string | undefined> = process.env): boolean {
  return (env.PLAY_BILLING_ALLOW_TEST_PURCHASES ?? "").trim().toLowerCase() === "true";
}

const tokenKey = (purchaseToken: string) => sha256Hex(purchaseToken);

async function paymentForToken(db: Database, purchaseToken: string) {
  const rows = await db
    .select()
    .from(payments)
    .where(and(eq(payments.provider, PLAY_PROVIDER), eq(payments.providerPaymentId, purchaseToken)))
    .limit(1);
  return rows[0] ?? null;
}

async function orderById(db: Database, orderId: string) {
  const rows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  return rows[0] ?? null;
}

async function hasOrderEvent(db: Database, orderId: string, type: string): Promise<boolean> {
  const rows = await db
    .select({ id: orderEvents.id })
    .from(orderEvents)
    .where(and(eq(orderEvents.orderId, orderId), eq(orderEvents.type, type)))
    .limit(1);
  return rows.length > 0;
}

/** Inserts a webhook_events claim; false when another request already holds it. */
async function claim(db: Database, externalEventId: string, eventType: string): Promise<boolean> {
  try {
    await db.insert(webhookEvents).values({
      id: newId("webhook"),
      provider: PLAY_PROVIDER,
      externalEventId,
      eventType,
      payloadHash: externalEventId,
      processedAt: new Date(),
    });
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

async function fetchPurchase(client: PlayBillingClient, productId: string, purchaseToken: string) {
  try {
    return await client.getProductPurchase(productId, purchaseToken);
  } catch (error) {
    if (error instanceof PlayApiError && [400, 404, 410].includes(error.status)) {
      throw new PlayPurchaseError("invalid_token", "Google Play does not recognise this purchase.");
    }
    throw error;
  }
}

/** Creates the order, its item and the pending payment for a token, once. */
async function ensureOrder(
  db: Database,
  input: VerifyPlayPurchaseInput,
  product: PlayProductRef,
  purchase: PlayProductPurchase,
) {
  const existing = await paymentForToken(db, input.purchaseToken);
  if (existing) return { payment: existing, created: false };

  const planRows = await db.select().from(plans).where(eq(plans.slug, product.planSlug)).limit(1);
  const plan = planRows[0];
  // No plan row at all: nothing can be recorded. The purchase is not
  // acknowledged, so Google refunds it automatically after 3 days. A plan that
  // exists but is no longer published is recorded and held for review below.
  if (!plan) throw new PlayPurchaseError("plan_unavailable", "This plan is not available.");
  const quantity = Math.max(1, Math.min(10, Math.trunc(purchase.quantity ?? 1)));
  const totals = calculateTotals([{ unitPriceMinor: plan.priceMinor, quantity }], plan.taxBps);
  const orderId = newId("order");
  const paymentId = newId("payment");
  try {
    await db.transaction(async (tx) => {
      await tx.insert(orders).values({
        id: orderId,
        orderNumber: generateOrderNumber(),
        email: input.email?.trim().toLowerCase() ?? "",
        customerName: input.name?.trim() ?? "",
        country: purchase.regionCode ?? "",
        userId: input.userId ?? null,
        status: "pending_payment",
        paymentStatus: "pending",
        fulfillmentStatus: "not_started",
        subtotalMinor: totals.subtotalMinor,
        taxMinor: totals.taxMinor,
        totalMinor: totals.totalMinor,
        currency: plan.currency,
        idempotencyKey: `gplay:${tokenKey(input.purchaseToken)}`,
        termsVersion: "terms-1.0",
        isDemo: demoMode,
      });
      await tx.insert(orderItems).values({
        id: newId("orderitem"),
        orderId,
        planId: plan.id,
        planName: plan.name,
        quantity,
        unitPriceMinor: plan.priceMinor,
        totalMinor: plan.priceMinor * quantity,
        costMinor: plan.costMinor * quantity,
        supplierKey: plan.supplierKey,
        supplierProductId: plan.supplierProductId,
        dataMb: plan.dataMb,
        validityDays: plan.validityDays,
        currency: plan.currency,
      });
      // The order total is the website price (bookkeeping). Google charged the
      // price set in Play Console, in the buyer's currency.
      await tx.insert(payments).values({
        id: paymentId,
        orderId,
        provider: PLAY_PROVIDER,
        providerPaymentId: input.purchaseToken,
        status: "pending",
        amountMinor: totals.totalMinor,
        currency: plan.currency,
        checkoutUrl: "",
      });
      await tx.insert(orderEvents).values({
        id: newId("orderevent"),
        orderId,
        type: "order.created",
        message: "Order created from a Google Play purchase in the Android app.",
        metadata: {
          paymentMethod: "google_play",
          playProductId: product.productId,
          playOrderId: purchase.orderId ?? null,
          playPurchaseState: purchase.purchaseState ?? null,
        },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      const raced = await paymentForToken(db, input.purchaseToken);
      if (raced) return { payment: raced, created: false };
    }
    throw error;
  }
  const payment = await paymentForToken(db, input.purchaseToken);
  if (!payment) throw new Error("Google Play payment was not recorded");
  return { payment, created: true };
}

/** Marks the token's order paid and queues fulfillment, exactly once. Returns whether it queued. */
async function markPaid(
  db: Database,
  paymentId: string,
  orderId: string,
  purchaseToken: string,
  productId: string,
  purchase: PlayProductPurchase,
): Promise<boolean> {
  let queued = false;
  try {
    await db.transaction(async (tx) => {
      try {
        await tx.insert(webhookEvents).values({
          id: newId("webhook"),
          provider: PLAY_PROVIDER,
          externalEventId: `purchase:${tokenKey(purchaseToken)}`,
          eventType: "payment.succeeded",
          payloadHash: tokenKey(purchaseToken),
          processedAt: new Date(),
        });
      } catch (error) {
        if (isUniqueViolation(error)) throw new AlreadyClaimed();
        throw error;
      }
      const updated = await tx
        .update(payments)
        .set({ status: "paid", updatedAt: new Date() })
        .where(and(eq(payments.id, paymentId), eq(payments.status, "pending")))
        .returning({ id: payments.id });
      if (updated.length === 0) return;
      const paidOrders = await tx
        .update(orders)
        .set({ paymentStatus: "paid", status: "processing", paidAt: new Date(), updatedAt: new Date() })
        .where(and(eq(orders.id, orderId), eq(orders.paymentStatus, "pending")))
        .returning({ id: orders.id });
      if (paidOrders.length === 0) return;
      await tx.insert(orderEvents).values({
        id: newId("orderevent"),
        orderId,
        type: "payment.succeeded",
        message: "Google Play purchase verified with the Play Developer API.",
        metadata: {
          provider: PLAY_PROVIDER,
          playProductId: productId,
          playOrderId: purchase.orderId ?? null,
          regionCode: purchase.regionCode ?? null,
        },
      });
      await tx.insert(outboxEvents).values({
        id: newId("outbox"),
        topic: "fulfillment.requested",
        aggregateType: "order",
        aggregateId: orderId,
        payload: { orderId, eventId: `gplay:${tokenKey(purchaseToken)}` },
      });
      queued = true;
    });
  } catch (error) {
    if (error instanceof AlreadyClaimed || isUniqueViolation(error)) return false;
    throw error;
  }
  return queued;
}

class AlreadyClaimed extends Error {}

/**
 * Acknowledges (and consumes) a purchase once its order is delivered. Safe to
 * call repeatedly. Returns true when the purchase is acknowledged.
 */
export async function acknowledgeIfDelivered(
  db: Database,
  client: PlayBillingClient,
  input: { orderId: string; productId: string; purchaseToken: string },
): Promise<boolean> {
  const order = await orderById(db, input.orderId);
  if (!order || order.paymentStatus !== "paid" || order.fulfillmentStatus !== "delivered") return false;
  if (await hasOrderEvent(db, order.id, "play.acknowledged")) return true;

  const purchase = await client.getProductPurchase(input.productId, input.purchaseToken);
  if (purchase.purchaseState !== 0) return false;
  if (purchase.acknowledgementState !== 1) await client.acknowledge(input.productId, input.purchaseToken);
  let consumed = purchase.consumptionState === 1;
  if (!consumed) {
    try {
      await client.consume(input.productId, input.purchaseToken);
      consumed = true;
    } catch (error) {
      // Acknowledged is what protects the sale; consuming only lets the customer
      // buy the same plan again. The sweep retries it.
      console.error("Google Play consume failed", error instanceof Error ? error.name : "unknown error");
    }
  }
  if (await claim(db, `ack:${tokenKey(input.purchaseToken)}`, "play.acknowledged")) {
    await db.insert(orderEvents).values({
      id: newId("orderevent"),
      orderId: order.id,
      type: "play.acknowledged",
      message: consumed
        ? "Google Play purchase acknowledged and consumed after delivery."
        : "Google Play purchase acknowledged after delivery (consume will be retried).",
      metadata: { provider: PLAY_PROVIDER, playProductId: input.productId, consumed },
    });
  }
  return true;
}

async function planIsForSale(db: Database, planSlug: string): Promise<boolean> {
  const rows = await db.select({ status: plans.status }).from(plans).where(eq(plans.slug, planSlug)).limit(1);
  return rows[0]?.status === "published";
}

/** Verifies a purchase token from the app and records, delivers and acknowledges it. */
export async function verifyPlayPurchase(
  db: Database,
  input: VerifyPlayPurchaseInput,
  deps: PlayDeps,
): Promise<PlayPurchaseResult> {
  if (typeof input.productId !== "string" || typeof input.purchaseToken !== "string" || !TOKEN_PATTERN.test(input.purchaseToken)) {
    throw new PlayPurchaseError("invalid_request", "The purchase details are incomplete.");
  }
  const planSlug = (deps.resolvePlanSlug ?? planSlugForProductId)(input.productId);
  if (!planSlug) throw new PlayPurchaseError("unknown_product", "This product is not sold in the app.");
  const product: PlayProductRef = { productId: input.productId, planSlug };

  const purchase = await fetchPurchase(deps.client, product.productId, input.purchaseToken);
  if (purchase.productId && purchase.productId !== product.productId) {
    throw new PlayPurchaseError("product_mismatch", "The purchase is for a different product.");
  }

  if (purchase.purchaseState === 1) {
    const existing = await paymentForToken(db, input.purchaseToken);
    if (existing && existing.status === "pending") await cancelPending(db, existing.id, existing.orderId, "cancelled before completion");
    return { status: "cancelled", duplicate: false, acknowledged: false };
  }

  const { payment } = await ensureOrder(db, input, product, purchase);
  const order = await orderById(db, payment.orderId);
  if (!order) throw new Error("Google Play order was not recorded");
  const accessToken = await createOrderAccessToken(db, order.id, order.userId ? ACCOUNT_ACCESS_DAYS : GUEST_ACCESS_DAYS);
  const base = { orderId: order.id, orderNumber: order.orderNumber, accessToken };

  if (purchase.purchaseState !== 0) {
    // Pending (for example cash payment at a shop): nothing is delivered until
    // Google reports it purchased. The sweep re-checks it.
    return { ...base, status: "pending", duplicate: false, acknowledged: false };
  }

  const holdReason =
    purchase.purchaseType === 0 && !(deps.allowTestPurchases ?? false)
      ? "Google Play test purchase (license tester). Not delivered and not acknowledged; set PLAY_BILLING_ALLOW_TEST_PURCHASES=true to deliver test purchases."
      : !(await planIsForSale(db, product.planSlug))
        ? "The plan is no longer for sale on the site. Not delivered and not acknowledged, so Google refunds it automatically after 3 days unless it is delivered manually."
        : null;
  if (holdReason && payment.status !== "paid") {
    if (await claim(db, `review:${tokenKey(input.purchaseToken)}`, "payment.review_required")) {
      await db.insert(orderEvents).values({
        id: newId("orderevent"),
        orderId: order.id,
        type: "payment.review_required",
        message: `Payment held for manual review: ${holdReason}`,
        metadata: { provider: PLAY_PROVIDER, playProductId: product.productId, reason: holdReason },
      });
      await alertAdmin(db, {
        kind: "payment.review_required",
        orderId: order.id,
        orderNumber: order.orderNumber,
        summary: `A Google Play purchase was held for review and NOT fulfilled: ${holdReason}`,
      });
    }
    return { ...base, status: "review", duplicate: false, acknowledged: false };
  }

  const wasPaid = payment.status === "paid";
  const queued = wasPaid
    ? false
    : await markPaid(db, payment.id, order.id, input.purchaseToken, product.productId, purchase);
  if (queued && deps.runFulfillment !== false) {
    try {
      await runOutboxAndJobs(db);
    } catch (error) {
      console.error("Fulfillment after Google Play purchase failed; the scheduled job will retry", error instanceof Error ? error.name : "unknown error");
    }
  }

  let acknowledged = false;
  try {
    acknowledged = await acknowledgeIfDelivered(db, deps.client, {
      orderId: order.id,
      productId: product.productId,
      purchaseToken: input.purchaseToken,
    });
  } catch (error) {
    console.error("Google Play acknowledge failed; the scheduled job will retry", error instanceof Error ? error.name : "unknown error");
  }
  const current = await orderById(db, order.id);
  return {
    ...base,
    status: current?.paymentStatus === "paid" && current.fulfillmentStatus === "delivered" ? "delivered" : current?.paymentStatus === "paid" ? "processing" : "review",
    duplicate: wasPaid || !queued,
    acknowledged,
  };
}

async function cancelPending(db: Database, paymentId: string, orderId: string, why: string) {
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(payments)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(and(eq(payments.id, paymentId), eq(payments.status, "pending")))
      .returning({ id: payments.id });
    if (updated.length === 0) return;
    await tx
      .update(orders)
      .set({ paymentStatus: "cancelled", status: "cancelled", updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.paymentStatus, "pending")));
    await tx.insert(orderEvents).values({
      id: newId("orderevent"),
      orderId,
      type: "payment.cancelled",
      message: `Google Play purchase ${why}. Nothing was delivered.`,
      metadata: { provider: PLAY_PROVIDER },
    });
  });
}

async function productIdForOrder(db: Database, orderId: string): Promise<string | null> {
  const rows = await db
    .select({ metadata: orderEvents.metadata })
    .from(orderEvents)
    .where(and(eq(orderEvents.orderId, orderId), eq(orderEvents.type, "order.created")))
    .orderBy(desc(orderEvents.createdAt))
    .limit(1);
  const value = (rows[0]?.metadata as Record<string, unknown> | undefined)?.playProductId;
  return typeof value === "string" ? value : null;
}

const LATE_DELIVERY_MS = 48 * 60 * 60 * 1000;

export interface PlaySweepResult {
  acknowledged: number;
  lateDeliveries: number;
  pendingChecked: number;
  voided: number;
  errors: number;
}

/**
 * Scheduled backstop (/api/jobs/run): acknowledges delivered purchases the
 * request path could not, re-checks pending purchases, and records refunds and
 * chargebacks from Google's voided purchases list.
 */
export async function runPlayBillingSweep(
  db: Database,
  deps: PlayDeps,
  now = new Date(),
): Promise<PlaySweepResult> {
  const result: PlaySweepResult = { acknowledged: 0, lateDeliveries: 0, pendingChecked: 0, voided: 0, errors: 0 };
  const day = 24 * 60 * 60 * 1000;

  const recent = await db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.provider, PLAY_PROVIDER),
        inArray(payments.status, ["paid", "pending"]),
        gte(payments.createdAt, new Date(now.getTime() - 30 * day)),
      ),
    )
    .limit(200);
  for (const payment of recent) {
    try {
      const productId = await productIdForOrder(db, payment.orderId);
      if (!productId) continue;
      if (payment.status === "pending") {
        result.pendingChecked += 1;
        await verifyPlayPurchase(db, { productId, purchaseToken: payment.providerPaymentId }, deps);
      } else if (await acknowledgeIfDelivered(db, deps.client, { orderId: payment.orderId, productId, purchaseToken: payment.providerPaymentId })) {
        result.acknowledged += 1;
      } else if (
        now.getTime() - payment.createdAt.getTime() > LATE_DELIVERY_MS &&
        (await claim(db, `late:${tokenKey(payment.providerPaymentId)}`, "fulfillment.needs_attention"))
      ) {
        // Paid but still not delivered: Google refunds unacknowledged purchases
        // automatically 3 days after purchase. Tell the admin while there is time.
        result.lateDeliveries += 1;
        const order = await orderById(db, payment.orderId);
        await alertAdmin(db, {
          kind: "fulfillment.needs_attention",
          orderId: payment.orderId,
          orderNumber: order?.orderNumber ?? null,
          summary:
            "A Google Play purchase was paid more than 48 hours ago and the eSIM is still not delivered. Google refunds it automatically 72 hours after purchase unless it is delivered (and then acknowledged by the scheduled job).",
        });
      }
    } catch (error) {
      result.errors += 1;
      console.error("Google Play sweep item failed", error instanceof Error ? error.name : "unknown error");
    }
  }

  try {
    const voided = await deps.client.listVoidedPurchases(now.getTime() - 30 * day);
    for (const item of voided) {
      if (!item.purchaseToken) continue;
      const payment = await paymentForToken(db, item.purchaseToken);
      if (!payment) continue;
      if (!(await claim(db, `voided:${tokenKey(item.purchaseToken)}`, "payment.refunded"))) continue;
      result.voided += 1;
      if (payment.status === "pending") {
        await cancelPending(db, payment.id, payment.orderId, "voided by Google");
        continue;
      }
      await db.transaction(async (tx) => {
        await tx
          .update(payments)
          .set({ status: "refunded", updatedAt: new Date() })
          .where(and(eq(payments.id, payment.id), eq(payments.status, "paid")));
        await tx
          .update(orders)
          .set({ paymentStatus: "refunded", updatedAt: new Date() })
          .where(and(eq(orders.id, payment.orderId), eq(orders.paymentStatus, "paid")));
        await tx.insert(orderEvents).values({
          id: newId("orderevent"),
          orderId: payment.orderId,
          type: "payment.refunded",
          message: "Google Play refunded or charged back this purchase (voided purchases list).",
          metadata: {
            provider: PLAY_PROVIDER,
            playOrderId: item.orderId ?? null,
            voidedReason: item.voidedReason ?? null,
            voidedSource: item.voidedSource ?? null,
          },
        });
      });
      const order = await orderById(db, payment.orderId);
      await alertAdmin(db, {
        kind: "payment.refunded",
        orderId: payment.orderId,
        orderNumber: order?.orderNumber ?? null,
        summary:
          "Google Play refunded a purchase. If the eSIM was already delivered, review whether it should be cancelled with the supplier.",
      });
    }
  } catch (error) {
    result.errors += 1;
    console.error("Google Play voided purchases check failed", error instanceof Error ? error.name : "unknown error");
  }
  return result;
}
