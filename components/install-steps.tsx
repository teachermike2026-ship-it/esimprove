import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";

const IOS_STEPS = [1, 2, 3, 4, 5] as const;
const ANDROID_STEPS = [1, 2, 3, 4, 5] as const;

/**
 * A simple phone outline used as a placeholder where a real screenshot of
 * each step will go. No real screenshots exist yet; the caption says so.
 */
function StepIllustration({ step, label }: { step: number; label: string }) {
  return (
    <figure className="install-shot">
      <svg viewBox="0 0 120 200" role="img" aria-label={label} className="install-shot-svg">
        <rect x="6" y="4" width="108" height="192" rx="18" className="install-shot-frame" />
        <rect x="16" y="22" width="88" height="152" rx="6" className="install-shot-screen" />
        <rect x="26" y="36" width="56" height="8" rx="4" className="install-shot-line" />
        <rect x="26" y="54" width="68" height="20" rx="6" className="install-shot-row" />
        <rect x="26" y="80" width="68" height="20" rx="6" className="install-shot-row" />
        <rect x="26" y="106" width="68" height="20" rx="6" className="install-shot-row install-shot-row-active" />
        <text x="60" y="160" textAnchor="middle" className="install-shot-step">
          {step}
        </text>
      </svg>
      <figcaption className="small muted">{label}</figcaption>
    </figure>
  );
}

/** Step-by-step install instructions for iPhone and Android, with placeholder illustrations. */
export async function InstallSteps({ headingLevel = 2 }: { headingLevel?: 2 | 3 }) {
  const { t, href } = await getI18n();
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const Sub = headingLevel === 2 ? "h3" : "h4";
  const platforms: Array<{ key: string; label: string; prefix: string; steps: readonly number[]; guide: string }> = [
    { key: "ios", label: t("install.iphone"), prefix: "ios", steps: IOS_STEPS, guide: "/guides/install-ios" },
    { key: "android", label: t("install.android"), prefix: "and", steps: ANDROID_STEPS, guide: "/guides/install-android" },
  ];
  return (
    <section className="install-steps" aria-labelledby="install-steps-title">
      <Heading id="install-steps-title">{t("install.title")}</Heading>
      <p className="muted">{t("install.body")}</p>
      <div className="install-platforms">
        {platforms.map((platform, index) => (
          <details key={platform.key} className="card install-platform" open={index === 0}>
            <summary>
              <Sub>{platform.label}</Sub>
            </summary>
            <ol className="install-list">
              {platform.steps.map((step) => (
                <li key={step}>
                  <StepIllustration step={step} label={t("install.placeholder")} />
                  <div>
                    <strong>{t(`install.${platform.prefix}${step}Title`)}</strong>
                    <p className="small">{t(`install.${platform.prefix}${step}Body`)}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link className="button button-ghost button-small" href={href(platform.guide)}>
              {t("install.fullGuide")}
            </Link>
          </details>
        ))}
      </div>
    </section>
  );
}
