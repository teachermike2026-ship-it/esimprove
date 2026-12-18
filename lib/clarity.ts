/**
 * Microsoft Clarity (heatmaps and session recordings). Off until
 * CLARITY_PROJECT_ID is set; the id is public, not a secret. It runs on public
 * website pages only, after the visitor accepts analytics.
 */
export const CLARITY_SCRIPT_ORIGIN = "https://www.clarity.ms";
export const CLARITY_CSP_SOURCE = "https://*.clarity.ms";

/** Pages that are personal or can have an order, reset or unsubscribe code in the address. */
const CLARITY_PRIVATE_PREFIXES = [
  "/admin",
  "/portal",
  "/orders",
  "/checkout",
  "/cart",
  "/login",
  "/register",
  "/privacy",
  "/verify-email",
  "/unsubscribe",
  "/delete-account",
  "/my-esims",
];

export function clarityProjectId(env: Record<string, string | undefined> = process.env): string {
  const id = env.CLARITY_PROJECT_ID?.trim() ?? "";
  return /^[a-z0-9]{6,20}$/i.test(id) ? id : "";
}

/** `path` without the language prefix. */
export function isClarityPrivatePath(path: string): boolean {
  return CLARITY_PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
