import Link from "next/link";
import { GlobeIcon, LockIcon, QrIcon } from "@/components/icons";
import { getI18n } from "@/lib/i18n/server";

/*
 * Android app home for beginners: one sentence, three tiny steps, then the
 * search box. Rendered with `hidden` and shown only in app tabs by
 * app/android-app-simple.css (html[data-android-app="1"], set before the
 * first paint), so the website home is unchanged and nothing flashes.
 */
export async function AppSimpleIntro() {
  const { t } = await getI18n();
  // One idea per line: "Internet for your phone when you travel." / "No SIM card needed."
  const lines = t("appSimple.tagline").split(/(?<=[.!?؟])\s+/);
  const steps = [
    { icon: <GlobeIcon />, text: <>{t("appSimple.step1")}</> },
    {
      icon: <LockIcon />,
      text: (
        <>
          <span data-app-billing-play="">{t("appSimple.step2Play")}</span>
          <span data-app-billing-other="">{t("appSimple.step2")}</span>
        </>
      ),
    },
    { icon: <QrIcon />, text: <>{t("appSimple.step3")}</> },
  ];
  return (
    <div className="es-app-intro" data-app-only="block" hidden>
      <p className="es-app-intro-tagline" role="heading" aria-level={1}>
        {lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>
      <ol className="es-app-steps" aria-label={t("appSimple.stepsLabel")}>
        {steps.map((step, index) => (
          <li key={index} className="es-app-step">
            <span className="es-app-step-icon" aria-hidden="true">
              {step.icon}
            </span>
            <span className="es-app-step-number" aria-hidden="true">
              {index + 1}
            </span>
            <span className="es-app-step-text">{step.text}</span>
          </li>
        ))}
      </ol>
      <p className="es-app-search-title">{t("appSimple.searchTitle")}</p>
    </div>
  );
}

/** One small line under "Popular destinations": the phone compatibility checker. */
export async function AppCompatibilityLink() {
  const { t, href } = await getI18n();
  return (
    <p className="es-app-compat" data-app-only="block" hidden>
      <Link href={href("/compatibility")}>{t("appSimple.compatible")}</Link>
    </p>
  );
}
