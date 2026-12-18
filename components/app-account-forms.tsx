"use client";

import { useActionState, useState, useTransition } from "react";
import { deleteAccountAction, savePlanAlertAction, type DeleteAccountState } from "@/app/portal/profile/account-actions";
import { useI18n } from "@/components/i18n-provider";
import type { PlanAlert, PlanAlertChoices } from "@/lib/plan-alerts";

/** One notification switch. It goes back if the choice could not be saved. */
function AlertSwitch({ alert, initial }: { alert: PlanAlert; initial: boolean }) {
  const { t, locale } = useI18n();
  const [on, setOn] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <label className="es-app-menu-row">
        <span>{t(`appAccount.alert.${alert}`)}</span>
        <input
          className="es-app-switch"
          type="checkbox"
          role="switch"
          checked={on}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.checked;
            setOn(next);
            setFailed(false);
            startTransition(async () => {
              const result = await savePlanAlertAction(alert, next, locale).catch(() => ({ ok: false }));
              if (!result.ok) {
                setOn(!next);
                setFailed(true);
              }
            });
          }}
        />
      </label>
      {failed ? (
        <p className="es-app-menu-error" role="alert">
          {t("appAccount.alertFailed")}
        </p>
      ) : null}
    </>
  );
}

export function PlanAlertSwitches({ choices }: { choices: PlanAlertChoices }) {
  return (
    <>
      <AlertSwitch alert="low_data" initial={choices.low_data} />
      <AlertSwitch alert="plan_ending" initial={choices.plan_ending} />
    </>
  );
}

/** Last step: type the account email, then delete. */
export function DeleteAccountForm({ email }: { email: string }) {
  const { t, locale } = useI18n();
  const [state, formAction, pending] = useActionState<DeleteAccountState, FormData>(deleteAccountAction, {});
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === email.trim().toLowerCase();
  return (
    <form className="card form" action={formAction}>
      {state.error ? (
        <div className="form-error" role="alert">
          {t(`appAccount.deleteError.${state.error}`)}
        </div>
      ) : null}
      <input type="hidden" name="locale" value={locale} />
      <div className="field">
        <label htmlFor="delete-email">{t("appAccount.deleteConfirmLabel", { email })}</label>
        <input
          id="delete-email"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="off"
          autoCapitalize="none"
          required
          maxLength={254}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </div>
      <button className="button es-app-delete" type="submit" disabled={pending || !matches}>
        {pending ? t("appAccount.deleting") : t("appAccount.deleteConfirm")}
      </button>
    </form>
  );
}

export function PrintButton({ label }: { label: string }) {
  return (
    <button className="button button-secondary es-no-print" type="button" onClick={() => window.print()}>
      {label}
    </button>
  );
}
