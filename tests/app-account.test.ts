/**
 * Account tab of the Android app: notification emails, deleting the account,
 * receipts and texts. Uses a throwaway database and a fake supplier; no real
 * supplier, payment or email call.
 */
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DatabaseHandle } from "@/lib/db/client";
import {
  emailEvents, esims, notifications, orderItems, orders, privacyRequests, rateLimitCounters, sessions, userConsents, userIdentities, users,
} from "@/lib/db/schema";
import { ANDROID_APP_VERSION } from "@/lib/android-app";
import { activeAppTab } from "@/lib/app-tabs";
import { createSession } from "@/lib/auth/session";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { locales } from "@/lib/i18n/config";
import { fetchEsimAccessUsage, type EsimAccessUsage } from "@/lib/integrations/supplier/esimaccess-orders";
import { dueAlerts, getPlanAlertChoices, runPlanAlerts, setPlanAlertChoice } from "@/lib/plan-alerts";
import { deleteOwnAccount } from "@/lib/privacy-requests";
import { updateUserPreferences } from "@/lib/user-preferences";
import { makeTestDb } from "./helpers/db";

const NOW = new Date("2026-12-17T12:00:00Z");
const source = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const usage = (patch: Partial<EsimAccessUsage> = {}): EsimAccessUsage => ({
  inUse: true,
  totalPlan: true,
  usedBytes: 10,
  totalBytes: 100,
  durationDays: 7,
  expiresAt: new Date(NOW.getTime() + 5 * 86_400_000),
  ...patch,
});

let handle: DatabaseHandle;
beforeAll(async () => {
  handle = await makeTestDb();
}, 180_000);
afterAll(async () => handle.close());

async function customer(id: string, role = "customer") {
  await handle.db.insert(users).values({ id, email: `${id}@example.test`, name: "Test Person", passwordHash: "x", role });
}

async function paidOrder(userId: string, key: string) {
  await handle.db.insert(orders).values({
    id: `order-${key}`, orderNumber: `ES-${key}`, email: `${userId}@example.test`, customerName: "Test Person", country: "JP", userId,
    status: "paid", paymentStatus: "paid", subtotalMinor: 500, taxMinor: 0, totalMinor: 500, currency: "USD",
    idempotencyKey: `idem-${key}`, termsVersion: "2", paidAt: NOW,
  });
  const planId = (await handle.db.query.plans.findFirst())?.id ?? null;
  await handle.db.insert(orderItems).values({
    id: `item-${key}`, orderId: `order-${key}`, planId: planId as string, planName: "Japan 5 GB", quantity: 1, unitPriceMinor: 500, costMinor: 200,
    totalMinor: 500, currency: "USD", dataMb: 5120, validityDays: 30, supplierKey: "esimaccess", supplierProductId: "P1",
  } as typeof orderItems.$inferInsert);
  await handle.db.insert(esims).values({
    id: `esim-${key}`, orderItemId: `item-${key}`, supplierKey: "esimaccess", supplierEsimId: `tran-${key}`, lpaCiphertext: "x", lpaIv: "x",
    lpaTag: "x", dekWrapped: "x", dekIv: "x", dekTag: "x", keyVersion: 1, createdAt: new Date(NOW.getTime() - 86_400_000),
  });
}

describe("which notification is due", () => {
  it("low data at 80% of a fixed total, never for a daily plan or an unused eSIM", () => {
    expect(dueAlerts(usage({ usedBytes: 79 }), NOW)).toEqual([]);
    expect(dueAlerts(usage({ usedBytes: 80 }), NOW)).toEqual(["low_data"]);
    expect(dueAlerts(usage({ usedBytes: 95, totalPlan: false }), NOW)).toEqual([]);
    expect(dueAlerts(usage({ usedBytes: 95, inUse: false }), NOW)).toEqual([]);
  });

  it("ending in the last 24 hours, never after the end or for a one-day plan", () => {
    const at = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);
    expect(dueAlerts(usage({ expiresAt: at(25) }), NOW)).toEqual([]);
    expect(dueAlerts(usage({ expiresAt: at(23) }), NOW)).toEqual(["plan_ending"]);
    expect(dueAlerts(usage({ expiresAt: at(-1) }), NOW)).toEqual([]);
    expect(dueAlerts(usage({ expiresAt: at(23), durationDays: 1 }), NOW)).toEqual([]);
  });
});

describe("supplier usage answer", () => {
  const credentials = { accessCode: "test", secretKey: "test" };
  const row = {
    esimTranNo: "T1", esimStatus: "IN_USE", dataType: 1, orderUsage: 800, totalVolume: 1000, totalDuration: 7, durationUnit: "DAY",
    expiredTime: "2026-12-20T06:20:00+0000",
  };
  const answer = (list: unknown[]) => (async () => Response.json({ success: true, obj: { esimList: list } })) as typeof fetch;

  it("reads the documented fields", async () => {
    expect(await fetchEsimAccessUsage("T1", { credentials, fetchImpl: answer([row]) })).toEqual({
      inUse: true, totalPlan: true, usedBytes: 800, totalBytes: 1000, durationDays: 7, expiresAt: new Date("2026-12-20T06:20:00Z"),
    });
  });

  it("never uses the numbers of another eSIM", async () => {
    expect(await fetchEsimAccessUsage("T2", { credentials, fetchImpl: answer([row]) })).toBeNull();
  });
});

describe("notification emails", () => {
  const low = async () => usage({ usedBytes: 90 });
  const nextRun = () => handle.db.delete(rateLimitCounters);
  beforeEach(nextRun);

  it("are off until switched on, go out once, in the customer's language", async () => {
    await customer("alerts");
    await paidOrder("alerts", "A1");
    expect(await getPlanAlertChoices(handle.db, "alerts")).toEqual({ low_data: false, plan_ending: false });
    expect(await runPlanAlerts(handle.db, { lookup: low, now: NOW })).toMatchObject({ ran: true, checked: 0, sent: 0 });

    await setPlanAlertChoice(handle.db, "alerts", "low_data", true);
    await updateUserPreferences(handle.db, "alerts", { locale: "fr" });
    // The same hour: nothing runs again.
    expect(await runPlanAlerts(handle.db, { lookup: low, now: NOW })).toMatchObject({ ran: false });
    await nextRun();
    expect(await runPlanAlerts(handle.db, { lookup: low, now: NOW })).toMatchObject({ checked: 1, sent: 1 });
    await nextRun();
    expect(await runPlanAlerts(handle.db, { lookup: low, now: NOW })).toMatchObject({ checked: 0, sent: 0 });

    const mails = await handle.db.select().from(emailEvents).where(eq(emailEvents.recipient, "alerts@example.test"));
    expect(mails).toHaveLength(1);
    expect(mails[0]!.subject).toBe(dictionaries.fr["planAlert.low_data.subject"]);
    expect(mails[0]!.bodyText).toContain("Japan 5 GB");
  });

  it("send only the notification that is switched on", async () => {
    await customer("ending");
    await paidOrder("ending", "B1");
    await setPlanAlertChoice(handle.db, "ending", "plan_ending", true);
    await runPlanAlerts(handle.db, { lookup: low, now: NOW });
    expect(await handle.db.select().from(emailEvents).where(eq(emailEvents.recipient, "ending@example.test"))).toHaveLength(0);
    await setPlanAlertChoice(handle.db, "ending", "plan_ending", false);
    expect((await getPlanAlertChoices(handle.db, "ending")).plan_ending).toBe(false);
  });

  it("a supplier error does not stop the run", async () => {
    await customer("broken");
    await paidOrder("broken", "C1");
    await setPlanAlertChoice(handle.db, "broken", "low_data", true);
    const result = await runPlanAlerts(handle.db, { lookup: async () => Promise.reject(new Error("down")), now: NOW });
    expect(result).toMatchObject({ ran: true, sent: 0, failed: 1 });
  });

  it("without live supplier ordering nothing is asked", async () => {
    expect(await runPlanAlerts(handle.db, { now: NOW })).toMatchObject({ ran: false, checked: 0 });
  });
});

describe("deleting the account", () => {
  it("removes the personal data and every way to sign in, and keeps the order", async () => {
    await customer("leaver");
    await paidOrder("leaver", "D1");
    await handle.db.insert(userIdentities).values({ id: "identity-1", userId: "leaver", provider: "google", subject: "g-1", email: "leaver@example.test" });
    await createSession(handle.db, "leaver", { ttlMinutes: 60 });
    await setPlanAlertChoice(handle.db, "leaver", "low_data", true);

    const { reference } = await deleteOwnAccount(handle.db, "leaver");

    const user = (await handle.db.select().from(users).where(eq(users.id, "leaver")))[0]!;
    expect(user).toMatchObject({ email: "deleted+leaver@privacy.invalid", name: "Deleted account" });
    for (const table of [userIdentities, sessions, userConsents, notifications] as const) {
      expect(await handle.db.select().from(table).where(eq(table.userId, "leaver"))).toHaveLength(0);
    }
    expect(await handle.db.select().from(orders).where(eq(orders.id, "order-D1"))).toHaveLength(1);
    expect((await handle.db.select().from(privacyRequests).where(eq(privacyRequests.reference, reference)))[0]).toMatchObject({
      status: "completed", requestType: "deletion",
    });
  });

  it("refuses staff accounts and changes nothing", async () => {
    await customer("boss", "admin");
    await expect(deleteOwnAccount(handle.db, "boss")).rejects.toThrow("Staff accounts");
    expect((await handle.db.select().from(users).where(eq(users.id, "boss")))[0]!.email).toBe("boss@example.test");
    expect(await handle.db.select().from(privacyRequests).where(eq(privacyRequests.userId, "boss"))).toHaveLength(0);
  });

  it("asks for the account email first, and the public page explains it", () => {
    const actions = source("app/portal/profile/account-actions.ts");
    expect(actions.indexOf('return { error: "email" }')).toBeGreaterThan(0);
    expect(actions.indexOf('return { error: "email" }')).toBeLessThan(actions.indexOf("await deleteOwnAccount("));
    const page = source("app/delete-account/page.tsx");
    for (const key of ["quick1", "quick2", "quick3", "deletedTitle", "keptTitle"]) expect(page).toContain(`deleteAccount.${key}`);
    expect(page).not.toContain("requireUser");
  });
});

describe("Account screen", () => {
  const menu = source("components/app-account-menu.tsx");

  it("has the parts in the requested order", () => {
    const parts = [
      "appAccount.editProfile", "appAccount.orders", "appAccount.payment\"", "appAccount.language", "appAccount.currency",
      "appAccount.notifications\"", "HELP_LINKS.map", "appAccount.rate", "nav.signOut", "profile.deleteTitle", "appAccount.version",
    ].map((part) => menu.lastIndexOf(part));
    expect(parts.every((position) => position > 0)).toBe(true);
    expect([...parts].sort((a, b) => a - b)).toEqual(parts);
  });

  it("is only for the app, and the website profile page is only for the website", () => {
    expect(menu).toContain('className="es-app-menu" data-app-only="block" hidden');
    expect(source("app/portal/profile/page.tsx").match(/data-web-only=""/g)).toHaveLength(2);
  });

  it("uses no class name of the website, whose styles would show hidden app parts there", () => {
    const names = (css: string) => new Set(css.match(/\.es-(?:app|receipt)[a-z-]*/g) ?? []);
    const website = names(["globals", "dark-mode", "dark-mode.generated", "android-app"].map((file) => source(`app/${file}.css`)).join("\n"));
    expect([...names(source("app/android-app-tabs.css"))].filter((name) => website.has(name))).toEqual([]);
  });

  it("shows the released app version", () => {
    expect(ANDROID_APP_VERSION).toBe(JSON.parse(source("android/twa-manifest.json")).appVersionName);
  });

  it("keeps Account highlighted on a receipt", () => {
    expect(activeAppTab("/ar/portal/orders/ES-1/receipt")).toBe("account");
    expect(activeAppTab("/ar/portal/orders/ES-1")).toBe("esims");
  });

  it("a receipt is only for the buyer of a paid order", () => {
    expect(source("app/portal/orders/[orderNumber]/receipt/page.tsx")).toContain(
      "if (!order || order.userId !== user.id || !RECEIPT_PAYMENT_STATUSES.includes(order.paymentStatus)) notFound();",
    );
  });

  it("is translated, with the same placeholders, and names no other way to pay", () => {
    const keys = Object.keys(dictionaries.en).filter((key) => /^(appAccount|receipt|planAlert|deleteAccount\.quick)/.test(key));
    expect(keys.length).toBeGreaterThan(45);
    const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const locale of locales) {
      const words = dictionaries[locale] as Record<string, string>;
      const english = dictionaries.en as Record<string, string>;
      for (const key of keys) {
        expect(words[key], `${locale} ${key}`).toBeTruthy();
        expect(holes(words[key]!), `${locale} ${key}`).toEqual(holes(english[key]!));
        expect(words[key], `${locale} ${key}`).not.toMatch(/usdt|crypto|cripto|whop|\bcards?\b|tarjeta|\bcartes?\b|بطاق/i);
      }
    }
  });
});
