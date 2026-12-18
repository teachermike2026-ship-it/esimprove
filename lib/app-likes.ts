/**
 * Android app only: destinations the customer tapped the heart on. Kept on
 * the phone (localStorage), never sent to the server. The Store hearts, the
 * My eSIMs "Liked plans" list and the tab bar badge all read this.
 */
import { useSyncExternalStore } from "react";

export const APP_LIKES_KEY = "esimprove:app-liked";
export const APP_LIKES_EVENT = "esimprove:app-liked";
const MAX_LIKES = 50;
const SLUG = /^[a-z0-9-]{1,80}$/;

/** Clean list from storage: valid slugs only, no repeats, at most MAX_LIKES. */
export function parseLikes(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((slug): slug is string => typeof slug === "string" && SLUG.test(slug)))].slice(0, MAX_LIKES);
  } catch {
    return [];
  }
}

const EMPTY: string[] = [];
let cache: { raw: string | null; list: string[] } = { raw: null, list: EMPTY };

function read(): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(APP_LIKES_KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== cache.raw) cache = { raw, list: parseLikes(raw) };
  return cache.list;
}

export function toggleLike(slug: string): boolean {
  const list = read();
  const on = !list.includes(slug);
  const next = on ? [slug, ...list].slice(0, MAX_LIKES) : list.filter((item) => item !== slug);
  try {
    window.localStorage.setItem(APP_LIKES_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the heart simply does not stay.
  }
  window.dispatchEvent(new Event(APP_LIKES_EVENT));
  return on;
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === APP_LIKES_KEY) onChange();
  };
  window.addEventListener(APP_LIKES_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(APP_LIKES_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** The liked destinations; empty on the server and before hydration. */
export function useLikes(): string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
