"use client";

import "./store-help.css";
import { useCallback, useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { swipeCloses } from "@/components/app-shop/plan-sheet";
import { useI18n } from "@/components/i18n-provider";
import { helpTexts, PHONE_BRANDS, PHONE_SUPPORT, type HelpTexts, type PhoneBrand } from "@/lib/app-store-help-texts";
import { reducedMotion } from "@/lib/app-store-view";

export type HelpSheet = "phone" | "how";

/** Length of the slide; keep in step with store-help.css. */
const SLIDE_MS = 280;
const STEP_MS = 3200;

/**
 * Android app only: a sheet that rises from the bottom. A modal <dialog>, closed
 * by the button, the dark area, Escape, a pull down or the phone's back button.
 */
function Sheet({ title, onClosed, children }: { title: string; onClosed: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const hasEntry = useRef(false);
  const drag = useRef<{ id: number; y: number; at: number } | null>(null);

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    if (panel.current) panel.current.style.transform = "";
    dialog.current?.setAttribute("data-leaving", "");
    window.setTimeout(onClosed, reducedMotion() ? 0 : SLIDE_MS);
    if (hasEntry.current) {
      hasEntry.current = false;
      window.history.back();
    }
  }, [onClosed]);

  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
    const root = document.documentElement;
    root.style.overflow = "hidden";
    if (!hasEntry.current) {
      window.history.pushState(window.history.state, "");
      hasEntry.current = true;
    }
    const onBack = () => {
      hasEntry.current = false;
      leave();
    };
    window.addEventListener("popstate", onBack);
    return () => {
      window.removeEventListener("popstate", onBack);
      root.style.removeProperty("overflow");
    };
  }, [leave]);

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as Element).closest("button")) return;
    drag.current = { id: event.pointerId, y: event.clientY, at: event.timeStamp };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    panel.current!.style.transform = `translateY(${Math.max(0, event.clientY - drag.current.y)}px)`;
  };
  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    drag.current = null;
    if (held?.id !== event.pointerId) return;
    panel.current!.style.transform = "";
    if (event.type === "pointerup" && swipeCloses(event.clientY - held.y, event.timeStamp - held.at)) leave();
  };

  return (
    <dialog
      ref={dialog}
      className="es-help"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) leave();
      }}
    >
      <div ref={panel} className="es-help-panel">
        <div className="es-help-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="es-help-close" aria-label={t("appShop.close")} onClick={leave}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M7 7l10 10M17 7 7 17" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function PhoneCheck({ texts }: { texts: HelpTexts }) {
  const [brand, setBrand] = useState<PhoneBrand>("iphone");
  const chosen = texts.brands[brand];
  return (
    <>
      <p className="es-help-tip">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <rect x="6" y="2.5" width="12" height="19" rx="3" />
          <path d="M10 18h4" />
        </svg>
        <b>{texts.tip}</b>
      </p>
      <p className="es-help-small">{texts.pick}</p>
      <div className="es-help-brands">
        {PHONE_BRANDS.map((id) => (
          <button key={id} type="button" aria-pressed={brand === id} onClick={() => setBrand(id)}>
            {texts.brands[id].name}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        <ul className="es-help-models">
          {chosen.models.map((model, index) => {
            const support = PHONE_SUPPORT[brand][index]!;
            return (
              <li key={model}>
                <span dir="auto">{model}</span>
                <b data-support={support}>{texts.support[support]}</b>
              </li>
            );
          })}
        </ul>
        <p className="es-help-small">{chosen.note}</p>
      </div>
      <p className="es-help-small">{texts.locked}</p>
    </>
  );
}

const STEP_ART = [
  <svg key="plan" viewBox="0 0 72 72" aria-hidden="true">
    <circle cx="36" cy="36" r="34" />
    <rect x="14" y="16" width="44" height="12" rx="4" className="es-help-paper" />
    <rect x="14" y="47" width="44" height="12" rx="4" className="es-help-paper" />
    <g className="es-help-pop">
      <rect x="12" y="31" width="48" height="13" rx="4" fill="var(--app-g)" />
      <path d="M17 37.5h16M48 37.5l2.4 2.4 4-4.4" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>,
  <svg key="qr" viewBox="0 0 72 72" aria-hidden="true">
    <circle cx="36" cy="36" r="34" />
    <rect x="20" y="20" width="32" height="32" rx="4" fill="#fff" stroke="var(--app-g)" strokeWidth="2" />
    <path d="M24 24h8v8h-8zM40 24h8v8h-8zM24 40h8v8h-8zM35 35h3v3h-3zM40 40h3v3h-3zM45 44h3v4h-3zM35 44h3v4h-3zM44 36h4v2h-4z" fill="#11182c" />
    <rect className="es-help-scan" x="18" y="22" width="36" height="2.4" rx="1" fill="#2dbb5f" />
  </svg>,
  <svg key="online" viewBox="0 0 72 72" aria-hidden="true">
    <circle cx="36" cy="36" r="34" />
    <g className="es-help-signal" fill="#2dbb5f">
      <rect x="18" y="44" width="7" height="8" rx="2" />
      <rect x="28" y="38" width="7" height="14" rx="2" />
      <rect x="38" y="31" width="7" height="21" rx="2" />
      <rect x="48" y="24" width="7" height="28" rx="2" />
    </g>
    <path
      d="M-7 0 5-1.5Q9 0 5 1.5ZM-1.5-.5-4.5-7H-2L2.5-.5ZM-1.5.5-4.5 7H-2L2.5.5Z"
      fill="var(--app-g)"
      transform="translate(26 20) rotate(-18) scale(1.5)"
    />
  </svg>,
];

function HowItWorks({ texts }: { texts: HelpTexts }) {
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(() => !reducedMotion());
  const last = texts.steps.length - 1;
  // Plays through once by itself; a tap takes over.
  useEffect(() => {
    if (!auto || step === last) return;
    const timer = window.setTimeout(() => setStep(step + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [auto, step, last]);
  const go = (to: number) => {
    setAuto(false);
    setStep(to);
  };
  return (
    <>
      <ol className="es-help-steps">
        {texts.steps.map((item, index) => (
          <li key={item.title} aria-current={index === step ? "step" : undefined}>
            {STEP_ART[index]}
            <span>
              <b>
                {index + 1}. {item.title}
              </b>
              {item.text}
            </span>
          </li>
        ))}
      </ol>
      <div className="es-help-bar" aria-hidden="true">
        <i style={{ transform: `scaleX(${(step + 1) / texts.steps.length})` }} />
      </div>
      <div className="es-help-nav">
        <button type="button" disabled={step === 0} onClick={() => go(step - 1)}>
          {texts.back}
        </button>
        <button type="button" className="es-help-main" onClick={() => go(step === last ? 0 : step + 1)}>
          {step === last ? texts.again : texts.next}
        </button>
      </div>
    </>
  );
}

/** The Store's help: "Is your device compatible?" and "How eSIM works?". */
export function StoreHelp({ sheet, onClosed }: { sheet: HelpSheet; onClosed: () => void }) {
  const { locale } = useI18n();
  const texts = helpTexts[locale];
  return (
    <Sheet title={sheet === "phone" ? texts.phoneTitle : texts.howTitle} onClosed={onClosed}>
      {sheet === "phone" ? <PhoneCheck texts={texts} /> : <HowItWorks texts={texts} />}
    </Sheet>
  );
}
