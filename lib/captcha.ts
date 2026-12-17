/**
 * Cloudflare Turnstile, the CAPTCHA of the guest checkout. Off until both keys
 * are set in the environment. The site key is public; the secret key is only
 * read here, on the server, and never logged.
 */
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";
export const TURNSTILE_SCRIPT_SRC = `${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`;
const VERIFY_URL = `${TURNSTILE_ORIGIN}/turnstile/v0/siteverify`;
const TIMEOUT_MS = 5_000;
const KEY = /^[A-Za-z0-9_-]{20,100}$/;

type Env = Record<string, string | undefined>;

function keys(env: Env): { site: string; secret: string } | null {
  const site = env.TURNSTILE_SITE_KEY?.trim() ?? "";
  const secret = env.TURNSTILE_SECRET_KEY?.trim() ?? "";
  return KEY.test(site) && KEY.test(secret) ? { site, secret } : null;
}

/** The public site key, or "" while the CAPTCHA is off (one key alone keeps it off). */
export function captchaSiteKey(env: Env = process.env): string {
  return keys(env)?.site ?? "";
}

/**
 * Checks the visitor's CAPTCHA answer with Cloudflare. A missing or refused
 * answer is false. If Cloudflare cannot be reached or rejects our own key the
 * buyer is let through (the rate limit and robot checks still apply), so an
 * outage never stops sales. The visitor's IP address is not sent.
 */
export async function verifyCaptcha(
  token: string,
  options: { env?: Env; fetchImpl?: typeof fetch } = {},
): Promise<boolean> {
  const configured = keys(options.env ?? process.env);
  if (!configured) return true;
  if (!token || token.length > 2048) return false;
  try {
    const response = await (options.fetchImpl ?? fetch)(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: configured.secret, response: token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const result = (await response.json()) as { success?: unknown; "error-codes"?: unknown };
    if (result.success === true) return true;
    const codes = Array.isArray(result["error-codes"]) ? result["error-codes"].map(String) : [];
    const ours = codes.filter((code) => /secret|internal-error|bad-request/.test(code));
    if (result.success === false && ours.length === 0) return false;
    console.error(`[captcha] check not possible, buyer let through: ${ours.join(", ") || `HTTP ${response.status}`}`);
  } catch (error) {
    console.error(`[captcha] check not possible, buyer let through: ${error instanceof Error ? error.name : "unknown error"}`);
  }
  return true;
}
