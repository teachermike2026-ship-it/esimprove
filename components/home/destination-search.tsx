import { DestinationAutocomplete } from "@/components/home/destination-autocomplete";
import { SearchIcon } from "@/components/icons";
import type { SearchDestination } from "@/lib/destination-search";
import { getI18n } from "@/lib/i18n/server";

export async function DestinationSearch({
  id,
  destinations,
  size = "hero",
}: {
  id: string;
  /** Countries the dropdown can suggest (lib/destination-search.ts). */
  destinations: SearchDestination[];
  size?: "hero" | "cta";
}) {
  const { t, href } = await getI18n();
  const inputId = `${id}-input`;

  return (
    <form
      className={`es-search es-search-${size}`}
      action={href("/search")}
      method="get"
      role="search"
    >
      <label className="visually-hidden" htmlFor={inputId}>
        {t("home.hero.searchLabel")}
      </label>
      <SearchIcon className="es-search-icon" />
      <DestinationAutocomplete
        inputId={inputId}
        placeholder={t("home.hero.searchPlaceholder")}
        appPlaceholder={size === "hero" ? t("appSimple.searchPlaceholder") : undefined}
        destinations={destinations}
      />
      <button className="es-search-button" type="submit" aria-label={t("home.hero.searchButton")}>
        <SearchIcon />
        <span>{t("home.hero.searchButton")}</span>
      </button>
    </form>
  );
}
