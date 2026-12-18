"use client";

import { useEffect, useRef } from "react";
import { countUp } from "@/lib/app-store-view";

/** A whole number that counts up from 0 when it appears, like the demo's Profile. */
export function AppCount({ value }: { value: number }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    countUp(ref.current, 0, value, 900, (n) => String(Math.round(n)));
  }, [value]);
  return (
    <b ref={ref} dir="ltr">
      {value}
    </b>
  );
}
