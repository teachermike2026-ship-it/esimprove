import { createSign } from "node:crypto";
import { ANDROID_PACKAGE_NAME } from "@/lib/android-app";

/**
 * Minimal Google Play Developer API client (androidpublisher v3) for one-time
 * in-app products. Authentication is a service account whose JSON key is read
 * ONLY from the GOOGLE_PLAY_SERVICE_ACCOUNT_JSON environment variable (raw JSON
 * or base64 of it). The key is never logged, returned or stored.
 *
 * Uses Node's built-in crypto (RS256 JWT -> OAuth access token); no extra
 * dependency. `fetch` is injectable so tests never call Google.
 */

export const PLAY_SERVICE_ACCOUNT_ENV = "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON";
const SCOPE = "https://www.googleapis.com/auth/androidpublisher";
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";

/** purchases.products resource (fields this app uses). */
export interface PlayProductPurchase {
  /** 0 purchased, 1 canceled, 2 pending. */
  purchaseState?: number;
  /** 0 not yet consumed, 1 consumed. */
  consumptionState?: number;
  /** 0 not yet acknowledged, 1 acknowledged. */
  acknowledgementState?: number;
  /** Present only for test (0), promo (1) and rewarded (2) purchases. */
  purchaseType?: number;
  orderId?: string;
  productId?: string;
  quantity?: number;
  regionCode?: string;
  purchaseTimeMillis?: string;
}

export interface PlayVoidedPurchase {
  purchaseToken: string;
  orderId?: string;
  voidedTimeMillis?: string;
  /** 0 other, 1 remorse, 2 not received, 3 defective, 4 accidental, 5 fraud, 6 friendly fraud, 7 chargeback. */
  voidedReason?: number;
  /** 0 user, 1 developer, 2 Google. */
  voidedSource?: number;
}

export interface PlayBillingClient {
  getProductPurchase(productId: string, purchaseToken: string): Promise<PlayProductPurchase>;
  acknowledge(productId: string, purchaseToken: string): Promise<void>;
  consume(productId: string, purchaseToken: string): Promise<void>;
  listVoidedPurchases(startTimeMillis: number): Promise<PlayVoidedPurchase[]>;
  /** Every in-app product of the app (inappproducts.list), for the catalogue check. */
  listInAppProducts(): Promise<PlayInAppProduct[]>;
}

export interface PlayInAppProduct {
  sku: string;
  /** "active" or "inactive". */
  status?: string;
  purchaseType?: string;
  defaultPrice?: { priceMicros?: string; currency?: string };
}

/** Google answered with an error. `status` 400/404/410 means the token is not a valid purchase. */
export class PlayApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "PlayApiError";
  }
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

/** Parses the service account key; null when it is missing or not a service account. Never throws the key. */
export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  const value = raw?.trim();
  if (!value) return null;
  const candidates = [value];
  if (!value.startsWith("{")) {
    try {
      candidates.push(Buffer.from(value, "base64").toString("utf8"));
    } catch {
      // not base64
    }
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Partial<ServiceAccount> & { type?: string };
      if (
        typeof parsed.client_email === "string" &&
        typeof parsed.private_key === "string" &&
        parsed.private_key.includes("PRIVATE KEY")
      ) {
        return {
          client_email: parsed.client_email,
          private_key: parsed.private_key,
          token_uri: typeof parsed.token_uri === "string" ? parsed.token_uri : undefined,
        };
      }
    } catch {
      // try the next form
    }
  }
  return null;
}

export function playBillingConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return parseServiceAccount(env[PLAY_SERVICE_ACCOUNT_ENV]) !== null;
}

const base64url = (input: Buffer | string) =>
  Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

export function signServiceAccountJwt(account: ServiceAccount, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: account.client_email,
      scope: SCOPE,
      aud: account.token_uri ?? DEFAULT_TOKEN_URI,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${base64url(signer.sign(account.private_key))}`;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

interface PlayApiOptions {
  env?: Record<string, string | undefined>;
  fetch?: FetchLike;
  packageName?: string;
}

/** Signed-in caller for androidpublisher paths under the app; null without a service account key. */
function createPlayApi(options: PlayApiOptions): ((path: string, init?: RequestInit) => Promise<Response>) | null {
  const account = parseServiceAccount((options.env ?? process.env)[PLAY_SERVICE_ACCOUNT_ENV]);
  if (!account) return null;
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  const packageName = options.packageName ?? ANDROID_PACKAGE_NAME;
  let cached: { token: string; expiresAt: number } | null = null;

  async function accessToken(): Promise<string> {
    if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
    const response = await doFetch(account!.token_uri ?? DEFAULT_TOKEN_URI, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: signServiceAccountJwt(account!),
      }).toString(),
    });
    if (!response.ok) throw new PlayApiError(response.status, "Google sign-in for the Play Developer API failed");
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new PlayApiError(502, "Google returned no access token");
    cached = { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
    return cached.token;
  }

  async function call(path: string, init: RequestInit = {}): Promise<Response> {
    const response = await doFetch(`${API}/${encodeURIComponent(packageName)}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${await accessToken()}`, ...(init.body ? { "content-type": "application/json" } : {}) },
    });
    if (!response.ok) {
      // Google's own reason (no secrets in it), shortened, to make failures diagnosable.
      const reason = await response
        .json()
        .then((body: { error?: { message?: unknown } }) => (typeof body?.error?.message === "string" ? body.error.message : ""))
        .catch(() => "");
      throw new PlayApiError(response.status, `Play Developer API returned ${response.status}${reason ? `: ${reason.slice(0, 300)}` : ""}`);
    }
    return response;
  }

  return call;
}

export function createPlayBillingClient(options: PlayApiOptions = {}): PlayBillingClient | null {
  const call = createPlayApi(options);
  if (!call) return null;

  const tokenPath = (productId: string, purchaseToken: string) =>
    `/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`;

  return {
    async getProductPurchase(productId, purchaseToken) {
      return (await (await call(tokenPath(productId, purchaseToken))).json()) as PlayProductPurchase;
    },
    async acknowledge(productId, purchaseToken) {
      await call(`${tokenPath(productId, purchaseToken)}:acknowledge`, { method: "POST", body: "{}" });
    },
    async consume(productId, purchaseToken) {
      await call(`${tokenPath(productId, purchaseToken)}:consume`, { method: "POST" });
    },
    async listVoidedPurchases(startTimeMillis) {
      const out: PlayVoidedPurchase[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < 20; page += 1) {
        const query = new URLSearchParams({ startTime: String(startTimeMillis), type: "0", maxResults: "1000" });
        if (pageToken) query.set("token", pageToken);
        const body = (await (await call(`/purchases/voidedpurchases?${query.toString()}`)).json()) as {
          voidedPurchases?: PlayVoidedPurchase[];
          tokenPagination?: { nextPageToken?: string };
        };
        out.push(...(body.voidedPurchases ?? []));
        pageToken = body.tokenPagination?.nextPageToken;
        if (!pageToken) break;
      }
      return out;
    },
    async listInAppProducts() {
      const out: PlayInAppProduct[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < 100; page += 1) {
        const query = new URLSearchParams({ maxResults: "1000" });
        if (pageToken) query.set("token", pageToken);
        const body = (await (await call(`/inappproducts?${query.toString()}`)).json()) as {
          inappproduct?: PlayInAppProduct[];
          tokenPagination?: { nextPageToken?: string };
        };
        out.push(...(body.inappproduct ?? []));
        pageToken = body.tokenPagination?.nextPageToken;
        if (!pageToken) break;
      }
      return out;
    },
  };
}

// ---------------------------------------------------------------- one-time products (catalogue)

/** Google's Money type. `units` is a whole-number string; `nanos` are billionths. */
export interface PlayMoney {
  currencyCode: string;
  units?: string;
  nanos?: number;
}

export interface PlayRegionalPrice {
  regionCode: string;
  price: PlayMoney;
  availability: "AVAILABLE" | "NO_LONGER_AVAILABLE" | "AVAILABLE_IF_RELEASED" | "AVAILABLE_FOR_OFFERS_ONLY";
}

export interface PlayPurchaseOption {
  purchaseOptionId: string;
  /** Output only: DRAFT, ACTIVE, INACTIVE or INACTIVE_PUBLISHED. */
  state?: string;
  buyOption?: { legacyCompatible?: boolean; multiQuantityEnabled?: boolean };
  regionalPricingAndAvailabilityConfigs?: PlayRegionalPrice[];
  newRegionsConfig?: { usdPrice: PlayMoney; eurPrice: PlayMoney; availability: "AVAILABLE" | "NO_LONGER_AVAILABLE" };
}

/** monetization.onetimeproducts resource (fields this app uses). */
export interface PlayOneTimeProduct {
  packageName: string;
  productId: string;
  listings: { languageCode: string; title: string; description: string }[];
  purchaseOptions: PlayPurchaseOption[];
}

export interface PlayPriceConversion {
  /** Tax-inclusive price per region code, in that region's currency. */
  regionPrices: Record<string, PlayMoney>;
  usdPrice: PlayMoney;
  eurPrice: PlayMoney;
  /** Google's regions version; required when writing prices. */
  regionsVersion: string;
}

export interface PlayPurchaseOptionRef {
  productId: string;
  purchaseOptionId: string;
}

/** Owner-only catalogue calls (the play:sync and play:check scripts). Not used by the website. */
export interface PlayCatalogClient {
  readonly packageName: string;
  listOneTimeProducts(): Promise<PlayOneTimeProduct[]>;
  convertRegionPrices(price: PlayMoney): Promise<PlayPriceConversion>;
  /** Creates or updates up to 100 products (allowMissing). */
  upsertOneTimeProducts(products: PlayOneTimeProduct[], regionsVersion: string): Promise<PlayOneTimeProduct[]>;
  /** Activates or deactivates up to 100 purchase options across products. */
  setPurchaseOptionStates(options: PlayPurchaseOptionRef[], state: "active" | "inactive"): Promise<void>;
  /** Deletes up to 100 products. Permanent: a deleted product ID can never be used again. */
  deleteOneTimeProducts?(productIds: string[]): Promise<void>;
}

export const PLAY_BATCH_LIMIT = 100;
const TOLERANT = "PRODUCT_UPDATE_LATENCY_TOLERANCE_LATENCY_TOLERANT";

export function createPlayCatalogClient(options: PlayApiOptions = {}): PlayCatalogClient | null {
  const call = createPlayApi(options);
  if (!call) return null;
  const packageName = options.packageName ?? ANDROID_PACKAGE_NAME;
  const post = async (path: string, body: unknown) =>
    (await call(path, { method: "POST", body: JSON.stringify(body) })).json() as Promise<Record<string, unknown>>;
  const limit = (count: number) => {
    if (count > PLAY_BATCH_LIMIT) throw new Error(`Google accepts at most ${PLAY_BATCH_LIMIT} items per batch`);
  };

  return {
    packageName,
    async listOneTimeProducts() {
      const out: PlayOneTimeProduct[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < 200; page += 1) {
        const query = new URLSearchParams({ pageSize: "1000" });
        if (pageToken) query.set("pageToken", pageToken);
        const body = (await (await call(`/oneTimeProducts?${query.toString()}`)).json()) as {
          oneTimeProducts?: PlayOneTimeProduct[];
          nextPageToken?: string;
        };
        out.push(...(body.oneTimeProducts ?? []));
        pageToken = body.nextPageToken;
        if (!pageToken) break;
      }
      return out;
    },
    async convertRegionPrices(price) {
      const body = (await post("/pricing:convertRegionPrices", { price })) as {
        convertedRegionPrices?: Record<string, { regionCode?: string; price?: PlayMoney }>;
        convertedOtherRegionsPrice?: { usdPrice?: PlayMoney; eurPrice?: PlayMoney };
        regionVersion?: { version?: string };
      };
      const regionPrices: Record<string, PlayMoney> = {};
      for (const [code, entry] of Object.entries(body.convertedRegionPrices ?? {})) {
        if (entry?.price?.currencyCode) regionPrices[entry.regionCode ?? code] = entry.price;
      }
      const other = body.convertedOtherRegionsPrice;
      const version = body.regionVersion?.version;
      if (!other?.usdPrice || !other.eurPrice || !version || Object.keys(regionPrices).length === 0) {
        throw new PlayApiError(502, "Google returned an incomplete price conversion");
      }
      return { regionPrices, usdPrice: other.usdPrice, eurPrice: other.eurPrice, regionsVersion: version };
    },
    async upsertOneTimeProducts(products, regionsVersion) {
      limit(products.length);
      if (products.length === 0) return [];
      const body = await post("/oneTimeProducts:batchUpdate", {
        requests: products.map((oneTimeProduct) => ({
          oneTimeProduct,
          updateMask: "listings,purchaseOptions",
          regionsVersion: { version: regionsVersion },
          allowMissing: true,
          latencyTolerance: TOLERANT,
        })),
      });
      return (body.oneTimeProducts as PlayOneTimeProduct[] | undefined) ?? [];
    },
    async setPurchaseOptionStates(refs, state) {
      limit(refs.length);
      if (refs.length === 0) return;
      const key = state === "active" ? "activatePurchaseOptionRequest" : "deactivatePurchaseOptionRequest";
      await post("/oneTimeProducts/-/purchaseOptions:batchUpdateStates", {
        requests: refs.map((ref) => ({
          [key]: { packageName, productId: ref.productId, purchaseOptionId: ref.purchaseOptionId, latencyTolerance: TOLERANT },
        })),
      });
    },
    async deleteOneTimeProducts(productIds) {
      limit(productIds.length);
      if (productIds.length === 0) return;
      // Google answers a delete with an empty body: do not parse it (a parse error would be retried,
      // and the retry fails because the deleted IDs are now reserved).
      await call("/oneTimeProducts:batchDelete", {
        method: "POST",
        body: JSON.stringify({ requests: productIds.map((productId) => ({ packageName, productId, latencyTolerance: TOLERANT })) }),
      });
    },
  };
}
