"use client";

// In the browser for the same reason as components/icons.tsx: smaller pages.
import { flagSrc, hasFlag, smallFlagSrc } from "@/lib/flags";

/**
 * A national flag for one ISO 3166-1 alpha-2 code. The image is decorative:
 * every caller shows the country name next to it, so it is hidden from
 * assistive technology and only carries a tooltip. `small` uses the light copy
 * made for the Android app's long lists (scripts/app-flags.mjs).
 */
export function CountryFlag({ code, label, eager, small }: { code: string; label?: string; eager?: boolean; small?: boolean }) {
  const normalized = code.trim().toUpperCase();
  if (!hasFlag(normalized)) {
    return (
      <span className="es-flag es-flag-fallback" aria-hidden="true" title={label}>
        {normalized.slice(0, 3)}
      </span>
    );
  }
  return (
    <span className="es-flag" aria-hidden="true" title={label}>
      {/* Static SVG flags from /public/flags: next/image adds nothing for these tiny vectors. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={small ? smallFlagSrc(normalized) : flagSrc(normalized)} alt="" width={32} height={24} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} />
    </span>
  );
}
