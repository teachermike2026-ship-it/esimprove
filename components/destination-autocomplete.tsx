"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "@/components/icons";
import { useI18n } from "@/components/i18n-provider";
import { CountryFlag } from "@/components/country-flag";

export interface SearchDestination {
  slug: string;
  name: string;
  /** Other names that should match (for example the English name on a translated page). */
  aliases: string[];
  countryCode: string;
  fromText: string | null;
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * "Where are you going?" search with destination autocomplete. Choosing a
 * suggestion opens that destination; pressing Enter without one searches the
 * catalogue (works without JavaScript through the form's GET action).
 */
export function DestinationAutocomplete({
  destinations,
  size = "hero",
  id: idProp,
}: {
  destinations: SearchDestination[];
  size?: "hero" | "cta";
  id?: string;
}) {
  const { t, href } = useI18n();
  const router = useRouter();
  const generated = useId();
  const id = idProp ?? generated;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const index = useMemo(
    () =>
      destinations.map((destination) => ({
        destination,
        keys: [destination.name, ...destination.aliases].map(normalize),
      })),
    [destinations],
  );

  const matches = useMemo(() => {
    const q = normalize(query);
    if (!q) return [];
    const starts: SearchDestination[] = [];
    const contains: SearchDestination[] = [];
    for (const { destination, keys } of index) {
      if (keys.some((key) => key.startsWith(q) || key.split(" ").some((word) => word.startsWith(q)))) starts.push(destination);
      else if (keys.some((key) => key.includes(q))) contains.push(destination);
    }
    return [...starts, ...contains].slice(0, 8);
  }, [index, query]);

  const listId = `${id}-list`;
  const showList = open && query.trim().length > 0;

  function go(destination: SearchDestination) {
    setOpen(false);
    router.push(href(`/destinations/${destination.slug}`));
  }

  return (
    <form
      className={`es-search es-search-${size} es-search-auto`}
      action={href("/search")}
      method="get"
      role="search"
      onSubmit={(event) => {
        const choice = active >= 0 ? matches[active] : matches.length === 1 ? matches[0] : undefined;
        if (choice) {
          event.preventDefault();
          go(choice);
        }
      }}
    >
      <label className="es-search-title" htmlFor={`${id}-input`}>
        {t("search.whereTo")}
      </label>
      <div className="es-search-field">
        <SearchIcon className="es-search-icon" />
        <input
          ref={inputRef}
          id={`${id}-input`}
          name="q"
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          placeholder={t("search.placeholder")}
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              setActive((value) => Math.min(value + 1, matches.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((value) => Math.max(value - 1, -1));
            } else if (event.key === "Escape") {
              setOpen(false);
              setActive(-1);
            }
          }}
        />
        <button className="es-search-button" type="submit" aria-label={t("home.hero.searchButton")}>
          <SearchIcon />
          <span>{t("home.hero.searchButton")}</span>
        </button>
      </div>
      {showList ? (
        <ul id={listId} role="listbox" className="es-search-list" aria-label={t("search.resultsAria")}>
          {matches.length === 0 ? (
            <li className="es-search-empty" role="presentation">
              {t("search.noMatch")}
            </li>
          ) : (
            matches.map((destination, position) => (
              <li
                key={destination.slug}
                id={`${id}-opt-${position}`}
                role="option"
                aria-selected={position === active}
                className={position === active ? "is-active" : undefined}
                onMouseDown={(event) => {
                  event.preventDefault();
                  go(destination);
                }}
                onMouseEnter={() => setActive(position)}
              >
                <span className="es-search-flag" aria-hidden="true">
                  <CountryFlag code={destination.countryCode} label={destination.name} />
                </span>
                <span className="es-search-name">{destination.name}</span>
                {destination.fromText ? (
                  <span className="es-search-price" dir="ltr">
                    {t("search.from", { price: destination.fromText })}
                  </span>
                ) : null}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </form>
  );
}
