import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";

const IOS_STEPS = [1, 2, 3, 4, 5] as const;
const ANDROID_STEPS = [1, 2, 3, 4, 5] as const;

/** Step-by-step install instructions for iPhone and Android. */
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
                  <span className="install-step-number" aria-hidden="true">
                    {step}
                  </span>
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
