"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, type ReactNode } from "react";
import { saveAgentSettingsAction, startJobAction, type AgentActionState } from "./actions";

function Result({ state }: { state: AgentActionState }) {
  if (state.error) return <div className="alert alert-error" role="alert">{state.error}</div>;
  if (state.ok) return <div className="alert alert-ok" role="status">{state.ok}</div>;
  return null;
}

export function JobForm({
  type,
  button,
  busyLabel = "Starting…",
  disabled,
  children,
}: {
  type: string;
  button: string;
  busyLabel?: string;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const [state, action, pending] = useActionState(startJobAction, {});
  return (
    <form action={action} className="form">
      <input type="hidden" name="type" value={type} />
      {children}
      <div>
        <button className="btn btn-primary" type="submit" disabled={pending || disabled}>
          {pending ? busyLabel : button}
        </button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function SettingsForm({ monthlyLimitUsd, dailyEnabled, maxLimit }: { monthlyLimitUsd: number; dailyEnabled: boolean; maxLimit: number }) {
  const [state, action, pending] = useActionState(saveAgentSettingsAction, {});
  return (
    <form action={action} className="form">
      <div className="field">
        <label htmlFor="agent-limit">Monthly limit in US dollars</label>
        <input id="agent-limit" name="monthlyLimitUsd" type="number" inputMode="decimal" min={0} max={maxLimit} step="0.01" required defaultValue={monthlyLimitUsd} />
        <p className="small muted">No job starts if it could go over this limit. 0 stops all jobs.</p>
      </div>
      <label className="checkbox">
        <input type="checkbox" role="switch" name="dailyEnabled" defaultChecked={dailyEnabled} />
        <span>Write 1 draft article every day (after 06:00 UTC)</span>
      </label>
      <div>
        <button className="btn btn-secondary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
      </div>
      <Result state={state} />
    </form>
  );
}

/** Reloads the job list while a job is running. */
export function RefreshWhileRunning({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 6_000);
    return () => window.clearInterval(timer);
  }, [active, router]);
  return null;
}
