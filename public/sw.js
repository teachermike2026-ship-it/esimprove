/*
 * Esimprove service worker — static assets and an offline page ONLY.
 *
 * Rules (see docs/android/AUDIT.md):
 * - Never cache HTML or navigations: every page carries a per-request CSP
 *   nonce, and pages may contain account, order, checkout or payment data.
 * - Never cache /api/*, server actions, RSC payloads, /_next/image, auth,
 *   checkout, portal, orders or admin responses. Only the allowlisted static
 *   prefixes below are cached.
 * - Navigations are network-only; on a network failure the static
 *   /offline.html (no scripts, no personal data) is shown.
 *
 * Kill switch: replace this file with one that only calls
 * self.registration.unregister() and deletes caches, or set
 * NEXT_PUBLIC_SERVICE_WORKER=off at build time, which makes the page
 * unregister the worker (components/service-worker-registrar.tsx).
 */

const VERSION = "v1";
const STATIC_CACHE = `esimprove-static-${VERSION}`;
const OFFLINE_CACHE = `esimprove-offline-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const MAX_STATIC_ENTRIES = 300;

// Same-origin path prefixes that only ever hold public, immutable or
// versioned static files.
const STATIC_PREFIXES = ["/_next/static/", "/flags/", "/brand/", "/icons/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("esimprove-") && key !== STATIC_CACHE && key !== OFFLINE_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      // Page loads go out while this worker is still starting, instead of after it.
      .then(() => self.registration.navigationPreload?.enable())
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

async function trimCache(cache) {
  const keys = await cache.keys();
  const excess = keys.length - MAX_STATIC_ENTRIES;
  for (let i = 0; i < excess; i += 1) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  // Only complete, same-origin, successful responses; never opaque or partial.
  if (response.ok && response.status === 200 && response.type === "basic") {
    cache.put(request, response.clone()).then(() => trimCache(cache));
  }
  return response;
}

async function networkOnlyWithOfflineFallback(request, preload) {
  try {
    return (await preload) || (await fetch(request));
  } catch (error) {
    const offline = await caches.match(OFFLINE_URL, { cacheName: OFFLINE_CACHE });
    if (offline) return offline;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Full page loads: never cached, offline page on network failure.
  if (request.mode === "navigate") {
    event.respondWith(networkOnlyWithOfflineFallback(request, event.preloadResponse));
    return;
  }

  // RSC payloads and prefetches are page data: always network.
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
  // Everything else (API, images, manifest, assetlinks, etc.) is untouched.
});
