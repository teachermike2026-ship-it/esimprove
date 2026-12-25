import { CheckIcon } from "@/components/icons";
import { getI18n } from "@/lib/i18n/server";

/** "Pick a country. Pay. You're online." as three ticked steps on one flight line. */
export async function ThreeSteps() {
  const { t } = await getI18n();
  const steps = t("home.travel.lead").split(". ").map((step) => step.replace(/\.$/, ""));
  return (
    <ol className="es-travel-steps">
      {steps.map((step) => (
        <li key={step}>
          <span aria-hidden="true">
            <CheckIcon />
          </span>
          {step}
        </li>
      ))}
    </ol>
  );
}
