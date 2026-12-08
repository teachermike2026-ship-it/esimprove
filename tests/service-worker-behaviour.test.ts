/**
 * Runs public/sw.js in a sandbox with fake Cache Storage and fetch, and checks
 * its real behaviour: static assets are cached, navigations and API/RSC
 * requests never are, and a failed navigation gets the offline page.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";

const ORIGIN = "https://esimprove.com";
const source = readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");

type Handler = (event: unknown) => void;

/** A worker resolves relative URLs against its origin; Node's Request does not. */
class WorkerRequest extends Request {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    const { cache: _cache, ...rest } = init ?? {};
    void _cache;
    super(typeof input === "string" ? new URL(input, ORIGIN) : input, rest);
  }
}

function makeWorker(network: (request: Request) => Promise<Response>) {
  const stores = new Map<string, Map<string, Response>>();
  const listeners = new Map<string, Handler>();
  const fetched: string[] = [];
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      match: async (req: Request | string) => store.get(typeof req === "string" ? new URL(req, ORIGIN).href : req.url)?.clone(),
      put: async (req: Request, res: Response) => void store.set(req.url, res),
      add: async (req: Request) => {
        const res = await network(req);
        if (!res.ok) throw new Error("add failed");
        store.set(req.url, res);
      },
      keys: async () => [...store.keys()].map((url) => new Request(url)),
      delete: async (req: Request) => store.delete(req.url),
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (req: string, options?: { cacheName?: string }) => {
      const names = options?.cacheName ? [options.cacheName] : [...stores.keys()];
      for (const name of names) {
        const hit = stores.get(name)?.get(new URL(req, ORIGIN).href);
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
  const self = {
    location: new URL(ORIGIN),
    addEventListener: (type: string, handler: Handler) => listeners.set(type, handler),
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
    registration: {},
  };
  const context = vm.createContext({
    self,
    caches,
    URL,
    Request: WorkerRequest,
    Response,
    fetch: async (request: Request) => {
      fetched.push(request.url);
      const response = await network(request);
      // Browsers report same-origin fetches as type "basic"; Node says "default".
      if (new URL(request.url).origin === ORIGIN) Object.defineProperty(response, "type", { value: "basic" });
      return response;
    },
  });
  vm.runInContext(source, context);

  async function lifecycle(type: "install" | "activate") {
    let pending: Promise<unknown> = Promise.resolve();
    listeners.get(type)!({ waitUntil: (p: Promise<unknown>) => (pending = p) });
    await pending;
  }

  /** Dispatches a fetch event; returns the response, or null when not intercepted. */
  async function dispatch(url: string, init: { mode?: string; method?: string; headers?: Record<string, string> } = {}) {
    const request = new Request(new URL(url, ORIGIN), { method: init.method ?? "GET", headers: init.headers });
    Object.defineProperty(request, "mode", { value: init.mode ?? "cors" });
    let responded = null as Promise<Response> | null;
    listeners.get("fetch")!({ request, respondWith: (p: Promise<Response>) => (responded = p) });
    return responded ? await responded : null;
  }

  const cachedUrls = () => [...stores.values()].flatMap((store) => [...store.keys()]);
  return { lifecycle, dispatch, cachedUrls, fetched, stores };
}

const page = (body: string) => new Response(body, { status: 200, headers: { "Content-Type": "text/html" } });

describe("service worker behaviour", () => {
  let online = true;
  let worker: ReturnType<typeof makeWorker>;

  beforeEach(async () => {
    online = true;
    worker = makeWorker(async (request) => {
      if (!online) throw new TypeError("Failed to fetch");
      const url = new URL(request.url);
      if (url.pathname === "/offline.html") return page("<h1>You're offline</h1>");
      return new Response(`body of ${url.pathname}`, { status: 200 });
    });
    await worker.lifecycle("install");
    await worker.lifecycle("activate");
  });

  it("precaches only the offline page on install", () => {
    expect(worker.cachedUrls()).toEqual([`${ORIGIN}/offline.html`]);
  });

  it("caches hashed static assets and serves them from cache afterwards", async () => {
    const first = await worker.dispatch("/_next/static/chunks/app-123.js");
    expect(await first!.text()).toBe("body of /_next/static/chunks/app-123.js");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(worker.cachedUrls()).toContain(`${ORIGIN}/_next/static/chunks/app-123.js`);
    online = false;
    const second = await worker.dispatch("/_next/static/chunks/app-123.js");
    expect(await second!.text()).toBe("body of /_next/static/chunks/app-123.js");
  });

  it("never caches page navigations, including portal and checkout", async () => {
    for (const url of ["/", "/portal", "/portal/esims/abc", "/checkout", "/orders/ES-1?token=secret", "/admin"]) {
      const response = await worker.dispatch(url, { mode: "navigate" });
      expect(response!.status).toBe(200);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(worker.cachedUrls()).toEqual([`${ORIGIN}/offline.html`]);
  });

  it("shows the offline page when a navigation fails, without caching anything new", async () => {
    online = false;
    const response = await worker.dispatch("/portal", { mode: "navigate" });
    expect(await response!.text()).toContain("You're offline");
    expect(worker.cachedUrls()).toEqual([`${ORIGIN}/offline.html`]);
  });

  it("does not intercept API, RSC, image-optimizer, POST or cross-origin requests", async () => {
    expect(await worker.dispatch("/api/track", { method: "POST" })).toBeNull();
    expect(await worker.dispatch("/api/health")).toBeNull();
    expect(await worker.dispatch("/portal?_rsc=abc")).toBeNull();
    expect(await worker.dispatch("/portal", { headers: { RSC: "1" } })).toBeNull();
    expect(await worker.dispatch("/_next/image?url=%2Fog.png&w=640&q=75")).toBeNull();
    expect(await worker.dispatch("/manifest.webmanifest")).toBeNull();
    expect(await worker.dispatch("/.well-known/assetlinks.json")).toBeNull();
    expect(await worker.dispatch("https://api.whop.com/v1/x")).toBeNull();
    expect(await worker.dispatch("/checkout", { method: "POST", mode: "navigate" })).toBeNull();
    expect(worker.cachedUrls()).toEqual([`${ORIGIN}/offline.html`]);
  });

  it("does not cache failed static responses", async () => {
    const failing = makeWorker(async () => new Response("nope", { status: 404 }));
    await expect(failing.lifecycle("install")).rejects.toThrow();
    const response = await failing.dispatch("/flags/xx.svg");
    expect(response!.status).toBe(404);
    expect(failing.cachedUrls()).toEqual([]);
  });

  it("removes caches from older worker versions on activate", async () => {
    worker.stores.set("esimprove-static-v0", new Map([[`${ORIGIN}/old.js`, new Response("old")]]));
    worker.stores.set("other-app-cache", new Map());
    await worker.lifecycle("activate");
    expect([...worker.stores.keys()].sort()).toEqual(["esimprove-offline-v1", "other-app-cache"]);
  });
});
