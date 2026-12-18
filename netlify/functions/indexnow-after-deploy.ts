/**
 * Netlify event function: after each production deploy, tells Bing (through
 * IndexNow) which pages to look at again. It reads the public sitemap and sends
 * the English addresses only, because every language version names the English
 * page as its canonical.
 *
 * Needs the Netlify environment variable INDEXNOW_KEY (8-128 letters, digits
 * or dashes; public, not a secret). Without it nothing is sent. A failure here
 * never affects the deploy or the site.
 */
interface DeployEvent {
  deploy?: { context?: string };
  site?: { url?: string };
}

const KEY_PATTERN = /^[a-zA-Z0-9-]{8,128}$/;

export function englishUrls(sitemapXml: string, origin: string): string[] {
  const urls = [...sitemapXml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((match) => match[1]!.replaceAll("&amp;", "&"));
  return [...new Set(urls)].filter((value) => {
    try {
      const url = new URL(value);
      return url.origin === origin && !/^\/(fr|es|ar)(\/|$)/.test(url.pathname);
    } catch {
      return false;
    }
  });
}

export async function submitAfterDeploy(event: DeployEvent, env: Record<string, string | undefined> = process.env): Promise<string> {
  if (event.deploy?.context !== "production") return "skipped: not a production deploy";
  const key = env.INDEXNOW_KEY?.trim() ?? "";
  if (!KEY_PATTERN.test(key)) return "skipped: INDEXNOW_KEY is not set";
  const site = env.URL ?? event.site?.url;
  if (!site) return "skipped: no site address";
  const { origin, host, protocol } = new URL(site);
  if (protocol !== "https:" || host.endsWith(".netlify.app")) return `skipped: ${host} is not the public site`;

  const keyLocation = `${origin}/indexnow-key.txt`;
  const keyFile = await fetch(keyLocation, { signal: AbortSignal.timeout(8_000) });
  if (!keyFile.ok || (await keyFile.text()).trim() !== key) return "skipped: /indexnow-key.txt does not show the key yet";

  const sitemap = await fetch(`${origin}/sitemap.xml`, { signal: AbortSignal.timeout(15_000) });
  if (!sitemap.ok) return `skipped: sitemap returned HTTP ${sitemap.status}`;
  const urlList = englishUrls(await sitemap.text(), origin).slice(0, 10_000);
  if (urlList.length === 0) return "skipped: no pages in the sitemap";

  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key, keyLocation, urlList }),
    signal: AbortSignal.timeout(8_000),
  });
  return `sent ${urlList.length} pages: HTTP ${response.status}`;
}

const handlers = {
  async deploySucceeded(event: DeployEvent): Promise<void> {
    try {
      console.log(`indexnow-after-deploy: ${await submitAfterDeploy(event)}`);
    } catch (error) {
      console.error("indexnow-after-deploy:", error instanceof Error ? error.message : "failed");
    }
  },
};

export default handlers;
