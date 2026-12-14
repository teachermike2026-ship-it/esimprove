"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { isAndroidAppSession } from "@/components/android-app-context";
import { CountryFlag } from "@/components/country-flag";
import { useI18n } from "@/components/i18n-provider";
import { suggestDestinations, type SearchDestination } from "@/lib/destination-search";

const noSubscription = () => () => {};

/**
 * The search box's text field with a destination dropdown (ARIA 1.2 combobox
 * with a listbox). From two typed letters it lists matching countries:
 * names in en/fr/es/ar and common names, starts-with first. Arrow keys move,
 * Enter opens the highlighted destination (or submits the search when none is
 * highlighted), Escape closes. Inside the Android app only countries sold in
 * the app are listed.
 */
export function DestinationAutocomplete({
  inputId,
  placeholder,
  appPlaceholder,
  destinations,
}: {
  inputId: string;
  placeholder: string;
  /** Shown instead of `placeholder` inside the Android app (the simple app home). */
  appPlaceholder?: string;
  destinations: SearchDestination[];
}) {
  const { t, href, locale } = useI18n();
  const router = useRouter();
  const inApp = useSyncExternalStore(noSubscription, isAndroidAppSession, () => false);
  const listId = `${useId().replace(/:/g, "")}-${inputId}-listbox`;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const suggestions = useMemo(
    () => suggestDestinations(destinations, query, { appOnly: inApp, locale }),
    [destinations, query, inApp, locale],
  );
  const expanded = open && suggestions.length > 0;
  const optionId = (index: number) => `${listId}-${index}`;

  function choose(destination: SearchDestination) {
    setOpen(false);
    setQuery(destination.label);
    router.push(href(`/destinations/${destination.slug}`));
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
    } else if (event.key === "Enter") {
      if (expanded && active >= 0 && suggestions[active]) {
        event.preventDefault();
        choose(suggestions[active]);
      }
    } else if (event.key === "Escape") {
      if (expanded) {
        event.preventDefault();
        setOpen(false);
        setActive(-1);
      }
    }
  }

  return (
    <>
      <input
        id={inputId}
        name="q"
        type="search"
        placeholder={inApp && appPlaceholder ? appPlaceholder : placeholder}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={t("destinationSearch.listLabel")}
        className="es-search-suggestions"
        hidden={!expanded}
      >
        {expanded
          ? suggestions.map((destination, index) => (
              <li
                key={destination.slug}
                id={optionId(index)}
                role="option"
                aria-selected={index === active}
                className="es-search-suggestion"
                // mousedown, not click: the field keeps focus until the page changes.
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(destination);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <CountryFlag code={destination.code} />
                <span>{destination.label}</span>
              </li>
            ))
          : null}
      </ul>
      <span className="visually-hidden" role="status" aria-live="polite">
        {open && query.trim().length >= 2
          ? suggestions.length > 0
            ? t("destinationSearch.count", { count: suggestions.length })
            : t("destinationSearch.none")
          : ""}
      </span>
    </>
  );
}
