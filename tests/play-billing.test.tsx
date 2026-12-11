/**
 * Google Play Billing for the Android app (ANDROID_APP_PURCHASE_MODE =
 * play_billing). Google, the supplier and the network are all fakes: nothing
 * here calls Google, eSIM Access, a payment provider or an email service.
 */
import { generateKeyPairSync, createVerify } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";

vi.mock("next/navigation", () => ({ usePathname: () => "/cart" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) =>
    createElement("a", { href, ...rest }, children),
}));

import type { DatabaseHandle } from "@/lib/db/client";
import { esims, orderEvents, orderItems, orders, payments, plans } from "@/lib/db/schema";
import { newId } from "@/lib/ids";
import { setSupplierAdapterOverride } from "@/lib/integrations/supplier";
import { setSupplierBalanceFetcherOverride } from "@/lib/fulfillment-readiness";
import { setFulfillmentSleepForTests } from "@/lib/fulfillment";
import { ProviderError, type CreateSupplierOrderInput, type SupplierAdapter, type SupplierEsim } from "@/lib/integrations/supplier/types";
import { androidAppBootScript, androidPurchaseMode, isAppBlockedPath, PLAY_BILLING_ATTRIBUTE } from "@/lib/android-app";
import { PLAY_PRODUCT_ID_PATTERN, planSlugForProductId, playProductIdForSlug } from "@/lib/play-billing/products";
import { PLAY_CSV_HEADER, buildPlayProductsCsv, comparePlayCatalog, expectedPlayPriceMicros, type CatalogPlan } from "@/lib/play-billing/catalog";
import { verifyOrderAccessToken } from "@/lib/orders";
import {
  PlayApiError,
  createPlayBillingClient,
  parseServiceAccount,
  signServiceAccountJwt,
  type PlayBillingClient,
  type PlayProductPurchase,
  type PlayVoidedPurchase,
} from "@/lib/play-billing/google-api";
import { PlayPurchaseError, runPlayBillingSweep, verifyPlayPurchase } from "@/lib/play-billing/purchases";
import { AppPurchaseNotice } from "@/components/android-app-context";
import { PlayBillingRecovery } from "@/components/play-billing-buy";
import { PlayBillingBuy, formatPlayPrice } from "@/components/play-billing-buy";
import { I18nProvider } from "@/components/i18n-provider";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { makeTestDb } from "./helpers/db";

const source = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

// ---------------------------------------------------------------- fakes

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const FAKE_ACCOUNT = {
  type: "service_account",
  client_email: "play-verifier@example-project.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  token_uri: "https://oauth2.googleapis.com/token",
};

class FakePlay implements PlayBillingClient {
  purchases = new Map<string, PlayProductPurchase>();
  voided: PlayVoidedPurchase[] = [];
  acknowledged: string[] = [];
  consumed: string[] = [];
  set(token: string, purchase: PlayProductPurchase) {
    this.purchases.set(token, { acknowledgementState: 0, consumptionState: 0, quantity: 1, ...purchase });
  }
  async getProductPurchase(_productId: string, token: string) {
    const purchase = this.purchases.get(token);
    if (!purchase) throw new PlayApiError(404, "not found");
    return { ...purchase };
  }
  async acknowledge(_productId: string, token: string) {
    this.acknowledged.push(token);
    this.purchases.get(token)!.acknowledgementState = 1;
  }
  async consume(_productId: string, token: string) {
    this.consumed.push(token);
    this.purchases.get(token)!.consumptionState = 1;
  }
  async listVoidedPurchases() {
    return this.voided;
  }
  async listInAppProducts() {
    return [];
  }
}

let profileNo = 1;
function profile(): SupplierEsim {
  const tail = String(profileNo++).padStart(4, "0");
  return { supplierEsimId: `3611300000${tail}`, iccid: `894310817000077${tail}`, lpa: `LPA:1$rsp.example.test$P${tail}`, smdpAddress: "rsp.example.test", matchingId: `P${tail}`, status: "GOT_RESOURCE" };
}

class FakeSupplier implements SupplierAdapter {
  readonly key = "esimaccess";
  readonly mode = "live" as const;
  readonly isMock = false;
  readonly capabilities = { createOrder: true };
  readonly retry = { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1, backoffMultiplier: 1 };
  readonly timeoutMs = 1000;
  readonly apiVersion = "fake";
  createCalls: CreateSupplierOrderInput[] = [];
  fail = false;
  private orders = new Map<string, string>();
  async createOrder(input: CreateSupplierOrderInput) {
    this.createCalls.push(input);
    if (this.fail) throw new ProviderError("supplier_error", "synthetic supplier failure", false);
    const orderNo = this.orders.get(input.transactionId) ?? `G${this.orders.size + 1}`;
    this.orders.set(input.transactionId, orderNo);
    return { supplierOrderId: orderNo, status: "ordered", esims: [] };
  }
  async getEsims() {
    return [profile()];
  }
  async getOrder(orderNo: string) {
    return { supplierOrderId: orderNo, status: "allocated", esims: [profile()] };
  }
  async healthCheck() {
    return { ok: true, message: "fake", checkedAt: new Date() };
  }
}

// ---------------------------------------------------------------- config

describe("product mapping (every plan)", () => {
  it("maps every plan slug to a Play product ID by one reversible rule", () => {
    for (const slug of ["esim-fr-3-30", "esim-us-0-5-daily", "esim-fr-1-daily-1mbps", "esim-eu-42-10-30", "esim-global-1-7"]) {
      const id = playProductIdForSlug(slug)!;
      expect(id).toBe(slug.replace(/-/g, "_"));
      expect(id).toMatch(PLAY_PRODUCT_ID_PATTERN);
      expect(planSlugForProductId(id)).toBe(slug);
    }
  });

  it("refuses IDs that are not ours or not valid for Play", () => {
    expect(playProductIdForSlug("Esim-FR")).toBeNull();
    expect(playProductIdForSlug("")).toBeNull();
    expect(planSlugForProductId("ESIM_FR")).toBeNull();
    expect(planSlugForProductId("esim fr")).toBeNull();
  });
});

describe("play_billing mode", () => {
  it("is a new value of ANDROID_APP_PURCHASE_MODE, off by default", () => {
    expect(androidPurchaseMode({})).toBe("in_app");
    expect(androidPurchaseMode({ ANDROID_APP_PURCHASE_MODE: " Play_Billing " })).toBe("play_billing");
  });

  it("blocks the website cart and checkout inside the app, like website_only", () => {
    for (const p of ["/cart", "/checkout", "/checkout/pay/pay_1", "/checkout/crypto/cp_1", "/es/cart"]) {
      expect(isAppBlockedPath("play_billing", p)).toBe(true);
    }
    for (const p of ["/", "/plans/esim-fr-3-30", "/checkout/success", "/portal"]) {
      expect(isAppBlockedPath("play_billing", p)).toBe(false);
    }
  });

  function runBoot(mode: Parameters<typeof androidAppBootScript>[0], search: string) {
    const attrs = new Map<string, string>();
    const store = new Map<string, string>();
    const context = {
      URLSearchParams,
      location: { search },
      document: { referrer: "", documentElement: { setAttribute: (k: string, v: string) => attrs.set(k, v) } },
      window: { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } },
    };
    vm.runInNewContext(androidAppBootScript(mode).replace("window.sessionStorage", "window.sessionStorage"), context);
    return attrs;
  }

  it("marks app tabs for Play and leaves normal browser tabs untouched", () => {
    const app = runBoot("play_billing", "?source=android-app");
    expect(app.get("data-app-purchase")).toBe("website_only");
    expect(app.get(PLAY_BILLING_ATTRIBUTE)).toBe("play");
    expect(runBoot("play_billing", "").size).toBe(0);
    expect(runBoot("website_only", "?source=android-app").has(PLAY_BILLING_ATTRIBUTE)).toBe(false);
  });
});

// ---------------------------------------------------------------- Google API client

describe("Play Developer API client", () => {
  it("reads the service account only from GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (raw or base64)", () => {
    const raw = JSON.stringify(FAKE_ACCOUNT);
    expect(parseServiceAccount(raw)?.client_email).toBe(FAKE_ACCOUNT.client_email);
    expect(parseServiceAccount(Buffer.from(raw).toString("base64"))?.client_email).toBe(FAKE_ACCOUNT.client_email);
    expect(parseServiceAccount(undefined)).toBeNull();
    expect(parseServiceAccount("not json")).toBeNull();
    expect(parseServiceAccount(JSON.stringify({ client_email: "x" }))).toBeNull();
    expect(createPlayBillingClient({ env: {} })).toBeNull();
  });

  it("signs a valid RS256 JWT for the androidpublisher scope", () => {
    const jwt = signServiceAccountJwt(parseServiceAccount(JSON.stringify(FAKE_ACCOUNT))!, 1_800_000_000);
    const [header, claims, signature] = jwt.split(".");
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${header}.${claims}`);
    expect(verifier.verify(publicKey, Buffer.from(signature!, "base64url"))).toBe(true);
    const decoded = JSON.parse(Buffer.from(claims!, "base64url").toString());
    expect(decoded).toMatchObject({ iss: FAKE_ACCOUNT.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", exp: 1_800_003_600 });
  });

  it("calls the purchases.products endpoints for esimprove.app with a bearer token", async () => {
    const calls: Array<{ url: string; method: string; auth?: string }> = [];
    const fakeFetch = async (url: string, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({ url, method: init?.method ?? "GET", auth: headers.authorization });
      if (url.startsWith("https://oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "ya29.fake", expires_in: 3600 }), { status: 200 });
      }
      if (url.includes("/voidedpurchases")) return new Response(JSON.stringify({ voidedPurchases: [{ purchaseToken: "tok" }] }));
      if (init?.method === "POST") return new Response("{}", { status: 200 });
      return new Response(JSON.stringify({ purchaseState: 0, orderId: "GPA.1" }), { status: 200 });
    };
    const client = createPlayBillingClient({ env: { GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify(FAKE_ACCOUNT) }, fetch: fakeFetch })!;
    expect((await client.getProductPurchase("esim_fr_3gb_30d", "tok.123")).purchaseState).toBe(0);
    await client.acknowledge("esim_fr_3gb_30d", "tok.123");
    await client.consume("esim_fr_3gb_30d", "tok.123");
    expect(await client.listVoidedPurchases(0)).toHaveLength(1);
    const base = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/esimprove.app";
    expect(calls.filter((c) => c.url.includes("oauth2"))).toHaveLength(1); // token cached
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(
      expect.arrayContaining([
        `GET ${base}/purchases/products/esim_fr_3gb_30d/tokens/tok.123`,
        `POST ${base}/purchases/products/esim_fr_3gb_30d/tokens/tok.123:acknowledge`,
        `POST ${base}/purchases/products/esim_fr_3gb_30d/tokens/tok.123:consume`,
      ]),
    );
    expect(calls.filter((c) => c.url.startsWith(base)).every((c) => c.auth === "Bearer ya29.fake")).toBe(true);
  });

  it("reports Google errors without exposing the key", async () => {
    const client = createPlayBillingClient({
      env: { GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify(FAKE_ACCOUNT) },
      fetch: async () => new Response("denied", { status: 401 }),
    })!;
    const error = await client.getProductPurchase("p", "t").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PlayApiError);
    expect(String((error as Error).message)).not.toContain("PRIVATE KEY");
  });
});

// ---------------------------------------------------------------- purchase flow (database)

describe("verify, deliver and acknowledge Google Play purchases", () => {
  let handle: DatabaseHandle;
  let supplier: FakeSupplier;
  let play: FakePlay;
  const PRODUCT = "esim_test_fr_3gb";
  const ARCHIVED = "esim_test_fr_old";
  const resolvePlanSlug = (id: string) => (id === PRODUCT ? "esim-fr-3-30-play-test" : id === ARCHIVED ? "esim-fr-old-play-test" : null);
  let seq = 0;
  const token = () => `play.token.${Date.now()}.${++seq}`;

  beforeAll(async () => {
    setSupplierBalanceFetcherOverride(async () => 1_000_000);
    setFulfillmentSleepForTests(async () => undefined);
    handle = await makeTestDb();
    const base = (await handle.db.select().from(plans).limit(1))[0]!;
    await handle.db.insert(plans).values({
      ...base,
      id: newId("plan"),
      slug: "esim-fr-3-30-play-test",
      name: "France 3GB 30Days",
      supplierKey: "esimaccess",
      supplierProductId: "PFR3G30D",
      costMinor: 250,
      priceMinor: 509,
      status: "published",
      isDemo: false,
      supplierMetadata: { dataType: 1 },
    });
    await handle.db.insert(plans).values({
      ...base,
      id: newId("plan"),
      slug: "esim-fr-old-play-test",
      name: "France 1GB 7Days (archived)",
      supplierKey: "esimaccess",
      supplierProductId: "PFROLD",
      status: "archived",
      isDemo: false,
    });
  }, 180_000);
  afterEach(() => setSupplierAdapterOverride(null));
  afterAll(async () => {
    setSupplierBalanceFetcherOverride(null);
    setFulfillmentSleepForTests(null);
    await handle.close();
  });

  function fresh() {
    supplier = new FakeSupplier();
    setSupplierAdapterOverride(() => supplier);
    play = new FakePlay();
    return { client: play, resolvePlanSlug };
  }
  const orderFor = async (orderNumber: string) => (await handle.db.select().from(orders).where(eq(orders.orderNumber, orderNumber)))[0]!;
  const eventsFor = async (orderId: string) => (await handle.db.select().from(orderEvents).where(eq(orderEvents.orderId, orderId))).map((e) => e.type);
  const esimCount = async (orderId: string) => {
    const items = await handle.db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    return (await handle.db.select().from(esims).where(eq(esims.orderItemId, items[0]!.id))).length;
  };

  it("purchased: verifies, delivers once through the existing flow, then acknowledges and consumes", async () => {
    const deps = fresh();
    const t = token();
    play.set(t, { purchaseState: 0, orderId: "GPA.1111", regionCode: "FR", productId: PRODUCT });
    const result = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps);
    expect(result).toMatchObject({ status: "delivered", acknowledged: true, duplicate: false });
    expect(result.accessToken).toBeTruthy();
    const order = await orderFor(result.orderNumber!);
    expect(order).toMatchObject({ paymentStatus: "paid", fulfillmentStatus: "delivered", country: "FR" });
    expect(await esimCount(order.id)).toBe(1);
    expect(supplier.createCalls).toHaveLength(1);
    expect(play.acknowledged).toEqual([t]);
    expect(play.consumed).toEqual([t]);
    const payment = (await handle.db.select().from(payments).where(eq(payments.orderId, order.id)))[0]!;
    expect(payment).toMatchObject({ provider: "google_play", status: "paid" });
    expect(await eventsFor(order.id)).toEqual(expect.arrayContaining(["order.created", "payment.succeeded", "play.acknowledged"]));
  });

  it("the same token can never deliver twice, even when sent concurrently", async () => {
    const deps = fresh();
    const t = token();
    play.set(t, { purchaseState: 0, productId: PRODUCT });
    const [a, b] = await Promise.all([
      verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps),
      verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps),
    ]);
    const again = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps);
    expect(a.orderNumber).toBe(b.orderNumber);
    expect(again.orderNumber).toBe(a.orderNumber);
    expect(again.duplicate).toBe(true);
    expect(supplier.createCalls).toHaveLength(1);
    expect(await esimCount((await orderFor(a.orderNumber!)).id)).toBe(1);
    expect((await handle.db.select().from(payments).where(eq(payments.providerPaymentId, t)))).toHaveLength(1);
  });

  it("pending: records the order but delivers nothing until Google says purchased", async () => {
    const deps = fresh();
    const t = token();
    play.set(t, { purchaseState: 2, productId: PRODUCT });
    const pending = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps);
    expect(pending.status).toBe("pending");
    const order = await orderFor(pending.orderNumber!);
    expect(order.paymentStatus).toBe("pending");
    expect(supplier.createCalls).toHaveLength(0);
    expect(play.acknowledged).toHaveLength(0);

    play.purchases.get(t)!.purchaseState = 0;
    const sweep = await runPlayBillingSweep(handle.db, deps);
    expect(sweep.pendingChecked).toBeGreaterThanOrEqual(1);
    expect((await orderFor(pending.orderNumber!)).fulfillmentStatus).toBe("delivered");
    expect(play.acknowledged).toEqual([t]);
  });

  it("cancelled: nothing is created or delivered; a pending order is cancelled", async () => {
    const deps = fresh();
    const t = token();
    play.set(t, { purchaseState: 1, productId: PRODUCT });
    expect(await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps)).toMatchObject({ status: "cancelled" });
    expect(await handle.db.select().from(payments).where(eq(payments.providerPaymentId, t))).toHaveLength(0);

    const t2 = token();
    play.set(t2, { purchaseState: 2, productId: PRODUCT });
    const pending = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t2 }, deps);
    play.purchases.get(t2)!.purchaseState = 1;
    await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t2 }, deps);
    expect(await orderFor(pending.orderNumber!)).toMatchObject({ paymentStatus: "cancelled", status: "cancelled" });
    expect(supplier.createCalls).toHaveLength(0);
  });

  it("test purchases (license testers) are held for review unless explicitly allowed", async () => {
    const deps = fresh();
    const t = token();
    play.set(t, { purchaseState: 0, purchaseType: 0, productId: PRODUCT });
    const held = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps);
    expect(held.status).toBe("review");
    expect(supplier.createCalls).toHaveLength(0);
    expect(play.acknowledged).toHaveLength(0);
    expect(await eventsFor((await orderFor(held.orderNumber!)).id)).toContain("payment.review_required");

    const t2 = token();
    play.set(t2, { purchaseState: 0, purchaseType: 0, productId: PRODUCT });
    const allowed = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t2 }, { ...deps, allowTestPurchases: true });
    expect(allowed.status).toBe("delivered");
  });

  it("rejects unknown tokens, unknown products and mismatched products before recording anything", async () => {
    const deps = fresh();
    await expect(verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: "play.token.unknown" }, deps)).rejects.toMatchObject({ code: "invalid_token" });
    await expect(verifyPlayPurchase(handle.db, { productId: "not_sold", purchaseToken: "play.token.whatever" }, deps)).rejects.toBeInstanceOf(PlayPurchaseError);
    await expect(verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: "bad token!" }, deps)).rejects.toMatchObject({ code: "invalid_request" });
    const t = token();
    play.set(t, { purchaseState: 0, productId: "some_other_product" });
    await expect(verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps)).rejects.toMatchObject({ code: "product_mismatch" });
    expect(await handle.db.select().from(payments).where(eq(payments.providerPaymentId, t))).toHaveLength(0);
  });

  it("does not acknowledge when delivery fails, so Google refunds automatically", async () => {
    const deps = fresh();
    supplier.fail = true;
    const t = token();
    play.set(t, { purchaseState: 0, productId: PRODUCT });
    const result = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps);
    expect(result.status).toBe("processing");
    expect(result.acknowledged).toBe(false);
    expect(play.acknowledged).toHaveLength(0);
    await runPlayBillingSweep(handle.db, deps);
    expect(play.acknowledged).toHaveLength(0);
  });

  it("repeat purchases of the same plan each deliver their own eSIM (consumed after each)", async () => {
    const deps = fresh();
    const t1 = token();
    const t2 = token();
    play.set(t1, { purchaseState: 0, productId: PRODUCT });
    const first = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t1 }, deps);
    play.set(t2, { purchaseState: 0, productId: PRODUCT });
    const second = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t2 }, deps);
    expect(first.orderNumber).not.toBe(second.orderNumber);
    expect([first.status, second.status]).toEqual(["delivered", "delivered"]);
    expect(play.consumed).toEqual([t1, t2]);
    expect(supplier.createCalls).toHaveLength(2);
  });

  it("logged out: a guest order with a private access link; signed in: attached to the account", async () => {
    const deps = fresh();
    const guestToken = token();
    play.set(guestToken, { purchaseState: 0, productId: PRODUCT });
    const guest = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: guestToken }, deps);
    const guestOrder = await orderFor(guest.orderNumber!);
    expect(guestOrder.userId).toBeNull();
    expect(guestOrder.email).toBe("");
    expect(await verifyOrderAccessToken(handle.db, guestOrder.id, guest.accessToken!)).toBe(true);

    const [user] = await handle.db.select().from((await import("@/lib/db/schema")).users).limit(1);
    const memberToken = token();
    play.set(memberToken, { purchaseState: 0, productId: PRODUCT });
    const member = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: memberToken, userId: user!.id, email: user!.email }, deps);
    expect((await orderFor(member.orderNumber!)).userId).toBe(user!.id);
  });

  it("paid but not delivered yet: stays processing, is acknowledged later, and warns the admin after 48 hours", async () => {
    const deps = fresh();
    supplier.fail = true;
    const t = token();
    play.set(t, { purchaseState: 0, productId: PRODUCT });
    const result = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps);
    expect(result.status).toBe("processing");
    const order = await orderFor(result.orderNumber!);

    const later = new Date(Date.now() + 49 * 60 * 60 * 1000);
    const sweep = await runPlayBillingSweep(handle.db, deps, later);
    expect(sweep.lateDeliveries).toBeGreaterThanOrEqual(1);
    expect((await runPlayBillingSweep(handle.db, deps, later)).lateDeliveries).toBe(0); // warned once
    const alerts = (await handle.db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id))).filter((e) => e.type === "admin.alert" && e.message.includes("48 hours"));
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.message).toContain("72 hours");

    // Delivered later (for example after a manual retry): the sweep acknowledges it.
    await handle.db.update(orders).set({ fulfillmentStatus: "delivered", status: "delivered" }).where(eq(orders.id, order.id));
    expect((await runPlayBillingSweep(handle.db, deps)).acknowledged).toBeGreaterThanOrEqual(1);
    expect(play.acknowledged).toContain(t);
  });

  it("a plan no longer for sale is recorded but held for review, never delivered", async () => {
    const deps = fresh();
    const t = token();
    play.set(t, { purchaseState: 0, productId: ARCHIVED });
    const result = await verifyPlayPurchase(handle.db, { productId: ARCHIVED, purchaseToken: t }, deps);
    expect(result.status).toBe("review");
    expect(supplier.createCalls).toHaveLength(0);
    expect(play.acknowledged).toHaveLength(0);
  });

  it("records refunds and chargebacks from Google's voided purchases and alerts the admin", async () => {
    const deps = fresh();
    const t = token();
    play.set(t, { purchaseState: 0, productId: PRODUCT });
    const result = await verifyPlayPurchase(handle.db, { productId: PRODUCT, purchaseToken: t }, deps);
    play.voided = [{ purchaseToken: t, orderId: "GPA.2222", voidedReason: 1, voidedSource: 0 }];
    const first = await runPlayBillingSweep(handle.db, deps);
    const second = await runPlayBillingSweep(handle.db, deps);
    expect(first.voided).toBe(1);
    expect(second.voided).toBe(0);
    const order = await orderFor(result.orderNumber!);
    expect(order.paymentStatus).toBe("refunded");
    expect((await handle.db.select().from(payments).where(eq(payments.orderId, order.id)))[0]!.status).toBe("refunded");
    expect(await eventsFor(order.id)).toEqual(expect.arrayContaining(["payment.refunded", "admin.alert"]));
  });
});

// ---------------------------------------------------------------- route

describe("POST /api/play-billing/verify", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  const request = (headers: Record<string, string> = {}) =>
    new NextRequest("https://esimprove.com/api/play-billing/verify", {
      method: "POST",
      headers: { "content-type": "application/json", host: "esimprove.com", ...headers },
      body: JSON.stringify({ productId: "esim_fr_3gb_30d", purchaseToken: "play.token.route" }),
    });

  it("is off unless ANDROID_APP_PURCHASE_MODE=play_billing", async () => {
    delete process.env.ANDROID_APP_PURCHASE_MODE;
    const { POST } = await import("@/app/api/play-billing/verify/route");
    expect((await POST(request({ origin: "https://esimprove.com" }))).status).toBe(404);
  });

  it("refuses cross-site calls and reports a missing service account as 503", async () => {
    process.env.ANDROID_APP_PURCHASE_MODE = "play_billing";
    delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
    const { POST } = await import("@/app/api/play-billing/verify/route");
    expect((await POST(request({ origin: "https://evil.example" }))).status).toBe(403);
    expect((await POST(request())).status).toBe(403);
    expect((await POST(request({ origin: "https://esimprove.com" }))).status).toBe(503);
  });
});

// ---------------------------------------------------------------- app UI

describe("app UI", () => {
  const render = (node: ReactNode, locale: "en" | "es" | "fr" | "ar" = "en") =>
    renderToStaticMarkup(
      <I18nProvider locale={locale} dir={locale === "ar" ? "rtl" : "ltr"} dictionary={getDictionary(locale)}>
        {node}
      </I18nProvider>,
    );

  it("renders nothing for normal browsers (the button appears only after the app check)", () => {
    expect(render(<PlayBillingBuy productId="esim_fr_3gb_30d" />)).toBe("");
    expect(render(<PlayBillingRecovery />)).toBe("");
  });

  it("formats Google's price in the visitor's language", () => {
    expect(formatPlayPrice({ currency: "EUR", value: "4.99" }, "fr")).toMatch(/4,99\s?€/);
    expect(formatPlayPrice({ currency: "USD", value: "5.09" }, "en")).toBe("$5.09");
  });

  it("is wired into the plan page only for mapped plans in play_billing mode", () => {
    const page = source("app/plans/[slug]/page.tsx");
    expect(page).toContain('androidPurchaseMode() === "play_billing" ? playProductIdForSlug(plan.slug) : null');
    expect(page).toContain("<PlayBillingBuy productId={playProductId} />");
    expect(source("app/layout.tsx")).toContain('{androidMode === "play_billing" ? <PlayBillingRecovery /> : null}');
  });

  it("the /cart notice in play mode points to plans and never mentions other ways to pay", () => {
    for (const locale of ["en", "es", "fr", "ar"] as const) {
      const html = render(<AppPurchaseNotice mode="play_billing" />, locale);
      expect(html).toContain('href="');
      expect(html).not.toMatch(/whop|usdt|crypto|card|website|tarjeta|carte|بطاقة/i);
    }
  });

  it("has every Play string in all four languages, with no other payment method named", () => {
    const en = getDictionary("en") as Record<string, string>;
    const keys = Object.keys(en).filter((k) => k.startsWith("playBilling.") || k.startsWith("appPurchase.play"));
    expect(keys.length).toBe(14);
    for (const locale of ["en", "es", "fr", "ar"] as const) {
      const dict = getDictionary(locale) as Record<string, string>;
      for (const key of keys) {
        expect(dict[key], `${locale} ${key}`).toBeTruthy();
        if (locale !== "en") expect(dict[key], `${locale} ${key}`).not.toBe(en[key]);
        expect(dict[key]).not.toMatch(/whop|usdt|crypto|card|website|tarjeta|carte|بطاقة/i);
      }
    }
  });
});

// ---------------------------------------------------------------- Android project

describe("Android project (1.1.0)", () => {
  const read = (p: string) => source(path.join("android", p));
  it("enables Play Billing with the BILLING permission, same package, versionCode 3", () => {
    const twa = JSON.parse(read("twa-manifest.json"));
    expect(twa.packageId).toBe("esimprove.app");
    expect(twa.features.playBilling.enabled).toBe(true);
    expect(twa.appVersionCode).toBe(3);
    expect(twa.appVersionName).toBe("1.1.0");
    const gradle = read("app/build.gradle");
    expect(gradle).toContain("versionCode 3");
    expect(gradle).toContain('versionName "1.1.0"');
    expect(gradle).toContain("com.google.androidbrowserhelper:billing:1.2.0");
    const manifest = read("app/src/main/AndroidManifest.xml");
    expect(manifest).toContain('<uses-permission android:name="com.android.vending.BILLING" />');
    expect(manifest).toContain("com.google.androidbrowserhelper.playbilling.provider.PaymentActivity");
    expect(manifest).toContain("com.google.androidbrowserhelper.playbilling.provider.PaymentService");
    expect(read("app/src/main/java/esimprove/app/DelegationService.java")).toContain(
      "registerExtraCommandHandler(new DigitalGoodsRequestHandler(getApplicationContext()));",
    );
  });

  it("keeps manifest-checksum.txt in step with twa-manifest.json", async () => {
    const { createHash } = await import("node:crypto");
    const json = read("twa-manifest.json").replace(/\r\n/g, "\n");
    expect(read("manifest-checksum.txt").trim()).toBe(createHash("sha1").update(json).digest("hex"));
  });
});

// ---------------------------------------------------------------- catalogue CSV and check

describe("Play catalogue: bulk-import CSV and differences", () => {
  const plansList: CatalogPlan[] = [
    { slug: "esim-fr-3-30", name: "France 3GB 30Days", priceMinor: 509, currency: "USD", status: "published" },
    { slug: "esim-us-3-30", name: "United States 3GB 30Days", priceMinor: 609, currency: "USD", status: "published" },
    { slug: "esim-tr-3-30", name: "Turkey 3GB; 30Days, \"promo\"", priceMinor: 409, currency: "USD", status: "published" },
    { slug: "esim-de-1-7", name: "Germany 1GB 7Days", priceMinor: 209, currency: "USD", status: "archived" },
  ];

  it("writes one active product per plan for sale, with Play's limits respected", () => {
    const { csv, rows, skipped } = buildPlayProductsCsv(plansList);
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe(PLAY_CSV_HEADER);
    expect(rows).toBe(3);
    expect(skipped).toEqual([]);
    expect(lines[1]).toBe("esim_fr_3_30,published,managed_by_android,false,en_US; France 3GB 30Days eSIM; Data-only eSIM: France 3GB 30Days. Delivered in the app with a QR code and manual activation code after purchase.,true,5090000,");
    // ";" inside a name would break the locale field; quotes are escaped.
    const turkey = lines.find((line) => line.startsWith("esim_tr_3_30"))!;
    expect(turkey).toContain('Turkey 3GB, 30Days, ""promo"" eSIM');
    expect(csv).not.toContain("esim_de_1_7");
  });

  it("applies a markup and exchange rate, rounded to whole cents", () => {
    expect(expectedPlayPriceMicros(509)).toBe(5_090_000);
    expect(expectedPlayPriceMicros(509, { markupPercent: 15 })).toBe(5_850_000);
    expect(expectedPlayPriceMicros(500, { exchangeRate: 10 })).toBe(50_000_000);
  });

  it("flags missing, inactive, mispriced, wrong-currency and no-longer-for-sale products", () => {
    const differences = comparePlayCatalog(plansList, [
      { productId: "esim_fr_3_30", status: "active", priceMicros: 5_090_000, currency: "USD" },
      { productId: "esim_us_3_30", status: "inactive", priceMicros: 5_990_000, currency: "USD" },
      { productId: "esim_de_1_7", status: "active", priceMicros: 2_090_000, currency: "USD" },
      { productId: "esim_xx_old", status: "active", priceMicros: 1_000_000, currency: "USD" },
    ]);
    const summary = differences.map((d) => `${d.kind}:${d.productId}`).sort();
    expect(summary).toEqual(
      [
        "active_but_not_for_sale:esim_de_1_7",
        "active_but_not_for_sale:esim_xx_old",
        "inactive_in_play:esim_us_3_30",
        "missing_in_play:esim_tr_3_30",
        "price_differs:esim_us_3_30",
      ].sort(),
    );
    const eur = comparePlayCatalog([plansList[0]!], [{ productId: "esim_fr_3_30", status: "active", priceMicros: 4_690_000, currency: "EUR" }]);
    expect(eur.map((d) => d.kind)).toEqual(["currency_differs"]);
    expect(comparePlayCatalog([plansList[0]!], [{ productId: "esim_fr_3_30", status: "active", priceMicros: 5_090_000, currency: "USD" }])).toEqual([]);
  });

  it("the owner script reads plans read-only and never writes to the database", () => {
    const script = source("scripts/play-billing-products.ts");
    expect(script).not.toMatch(/\.(insert|update|delete)\(|runMigrations/);
    expect(script).toContain("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON");
    expect(JSON.parse(source("package.json")).scripts["play:check"]).toBe("tsx scripts/play-billing-products.ts check");
  });
});
