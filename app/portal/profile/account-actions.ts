"use server";

import { redirect } from "next/navigation";
import { recordAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/guards";
import { clearSessionCookie, getCurrentUser, requestMeta } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { isLocale, localizedHref, resolveLocale } from "@/lib/i18n/config";
import { PLAN_ALERTS, setPlanAlertChoice, type PlanAlert } from "@/lib/plan-alerts";
import { deleteOwnAccount } from "@/lib/privacy-requests";
import { updateUserPreferences } from "@/lib/user-preferences";
import { formString, normalizeEmail } from "@/lib/validation";

/** Saves one notification switch. Emails follow the language used when it is switched on. */
export async function savePlanAlertAction(alert: PlanAlert, accepted: boolean, locale: string): Promise<{ ok: boolean }> {
  if (!PLAN_ALERTS.includes(alert) || typeof accepted !== "boolean") return { ok: false };
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const db = await getDb();
  await setPlanAlertChoice(db, user.id, alert, accepted, await requestMeta());
  if (accepted && isLocale(locale)) await updateUserPreferences(db, user.id, { locale });
  await recordAudit(db, {
    actorType: "user",
    actorId: user.id,
    action: "account.plan_alert_update",
    entityType: "user",
    entityId: user.id,
    metadata: { alert, accepted },
  });
  return { ok: true };
}

export type DeleteAccountState = { error?: "email" | "staff" | "failed" };

/** Deletes the signed-in customer's account after they typed their email address. */
export async function deleteAccountAction(_previous: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
  const user = await requireUser("/portal/profile/delete");
  if (user.role !== "customer") return { error: "staff" };
  if (normalizeEmail(formString(formData, "email")) !== normalizeEmail(user.email)) return { error: "email" };
  try {
    await deleteOwnAccount(await getDb(), user.id);
  } catch (error) {
    console.error("Account deletion failed", error instanceof Error ? error.name : "unknown error");
    return { error: "failed" };
  }
  await clearSessionCookie();
  redirect(localizedHref("/delete-account?deleted=1", resolveLocale(formString(formData, "locale"))));
}
