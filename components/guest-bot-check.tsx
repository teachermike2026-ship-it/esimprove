"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { BOT_CHECK_FIELDS } from "@/lib/bot-check";
import { TURNSTILE_SCRIPT_SRC } from "@/lib/captcha";

interface Turnstile {
  render: (element: HTMLElement, options: Record<string, unknown>) => string | undefined;
  reset: (id: string) => void;
  remove: (id: string) => void;
}

let scriptLoad: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  scriptLoad ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.onload = () => {
      const api = (window as Window & { turnstile?: Turnstile }).turnstile;
      if (api) resolve(api);
      else reject(new Error("Turnstile unavailable"));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Turnstile blocked"));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    // Allow another try when the form is opened again.
    scriptLoad = null;
    throw error;
  });
  return scriptLoad;
}

/**
 * Guest checkout only: the CAPTCHA (when its keys are set) and the signs the
 * server uses to spot robots (lib/bot-check.ts). `attempt` changes after each
 * answer from the server, because a CAPTCHA answer works only once.
 */
export function GuestBotCheck({ siteKey, shownAt, attempt }: { siteKey: string; shownAt: number; attempt: unknown }) {
  const { t, locale } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<{ api: Turnstile; id: string } | null>(null);
  // Keep the first time: an error answer draws the page again.
  const [firstShownAt] = useState(shownAt);
  const [token, setToken] = useState("");
  const [failed, setFailed] = useState(false);
  const [automated, setAutomated] = useState(false);

  useEffect(() => {
    // Set by browsers that a program controls. Only known in the browser.
    const timer = window.setTimeout(() => setAutomated(navigator.webdriver === true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!siteKey) return;
    let gone = false;
    loadTurnstile()
      .then((api) => {
        if (gone || !box.current) return;
        const id = api.render(box.current, {
          sitekey: siteKey,
          action: "guest_checkout",
          language: locale,
          theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
          size: "flexible",
          "response-field": false,
          callback: (answer: string) => {
            setFailed(false);
            setToken(answer);
          },
          "expired-callback": () => setToken(""),
          "error-callback": () => {
            setToken("");
            setFailed(true);
            return true;
          },
        });
        if (id) widget.current = { api, id };
      })
      .catch(() => {
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      if (widget.current) widget.current.api.remove(widget.current.id);
      widget.current = null;
    };
  }, [siteKey, locale]);

  const firstAttempt = useRef(attempt);
  useEffect(() => {
    if (firstAttempt.current === attempt) return;
    firstAttempt.current = attempt;
    // The message is at the top of the form, out of sight next to the button on a phone.
    document.querySelector(".checkout-form .form-error")?.scrollIntoView({ block: "center" });
    if (!widget.current) return;
    widget.current.api.reset(widget.current.id);
    const timer = window.setTimeout(() => setToken(""), 0);
    return () => window.clearTimeout(timer);
  }, [attempt]);

  return (
    <>
      <div className="honeypot" aria-hidden="true">
        <label htmlFor="checkout-website">{t("contact.honeypot")}</label>
        <input id="checkout-website" name={BOT_CHECK_FIELDS.trap} type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <input type="hidden" name={BOT_CHECK_FIELDS.shownAt} value={firstShownAt} />
      <input type="hidden" name={BOT_CHECK_FIELDS.automated} value={automated ? "1" : ""} />
      {siteKey ? (
        <div className="field">
          <input type="hidden" name={BOT_CHECK_FIELDS.captcha} value={token} />
          <div ref={box} data-captcha="" style={{ minHeight: 65 }} />
          {failed ? (
            <p className="form-note" role="alert">
              {t("checkout.captchaUnavailable")}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
