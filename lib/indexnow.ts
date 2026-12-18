import { noIndex, siteUrl } from "@/lib/config";

/**
 * Tells Bing (and the other IndexNow search engines) that pages changed.
 * Used when an article is published from the admin. Sends nothing unless
 * INDEXNOW_KEY is set and the site is the public https site (never localhost,
 * previews or noindex deployments). Never throws: publishing must not fail
 * because a search engine is slow.
 */
const KEY_PATTERN = /^[a-zA-Z0-9-]{8,128}$/;

export function indexNowTarget(env: Record<string, string | undefined> = process.env, site = siteUrl, blocked = noIndex) {
  const key = env.INDEXNOW_KEY?.trim() ?? "";
  if (!KEY_PATTERN.test(key) || blocked) return null;
  let url: URL;
  try {
    url = new URL(site);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) || url.hostname.endsWith(".localhost") || url.hostname.endsWith(".netlify.app")) {
    return null;
  }
  return { key, host: url.host, origin: url.origin };
}

export async function submitToIndexNow(paths: string[]): Promise<string> {
  const target = indexNowTarget();
  if (!target) return "skipped";
  const urlList = [...new Set(paths)].map((p) => `${target.origin}${p.startsWith("/") ? p : `/${p}`}`);
  if (urlList.length === 0) return "skipped";
  try {
    const response = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: target.host, key: target.key, keyLocation: `${target.origin}/indexnow-key.txt`, urlList }),
      signal: AbortSignal.timeout(6_000),
    });
    return `HTTP ${response.status}`;
  } catch {
    return "failed";
  }
}
