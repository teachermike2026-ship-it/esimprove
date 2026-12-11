import { playDescription, playPriceMicrosForPlan, playTitle, type CatalogPlan, type CostPricing, type PlayCatalogProduct } from "@/lib/play-billing/catalog";
import type {
  PlayMoney,
  PlayOneTimeProduct,
  PlayPriceConversion,
  PlayPurchaseOption,
  PlayPurchaseOptionRef,
} from "@/lib/play-billing/google-api";
import { playProductIdForSlug } from "@/lib/play-billing/products";

/**
 * Site plans <-> Google Play "one-time products" (the model that replaced
 * in-app products; Play Console no longer offers a CSV import for it).
 * Pure functions: the play:sync / play:check scripts feed them the plans from
 * the database and the products from the Play Developer API.
 *
 * Every product gets one purchase option, "buy", marked legacy compatible so
 * the app's billing library and the purchases.products API (used by
 * /api/play-billing/verify) keep working with it.
 */

export const BUY_OPTION_ID = "buy";
const LANGUAGE = "en-US";

export function usdMoney(cents: number): PlayMoney {
  const whole = Math.floor(cents / 100);
  return { currencyCode: "USD", units: String(whole), nanos: (cents - whole * 100) * 10_000_000 };
}

export function moneyToMicros(money: PlayMoney | undefined): number | null {
  if (!money) return null;
  const units = Number(money.units ?? "0");
  if (!Number.isFinite(units)) return null;
  return units * 1_000_000 + Math.round((money.nanos ?? 0) / 1000);
}

/** The purchase option this app sells through: "buy", else the legacy-compatible buy option. */
export function sellingOption(product: PlayOneTimeProduct): PlayPurchaseOption | undefined {
  const options = product.purchaseOptions ?? [];
  return (
    options.find((option) => option.purchaseOptionId === BUY_OPTION_ID) ??
    options.find((option) => option.buyOption?.legacyCompatible)
  );
}

/** USD price of a product in micros: the new-regions USD price, else the US price. */
export function productUsdMicros(product: PlayOneTimeProduct): number | null {
  const option = sellingOption(product);
  if (!option) return null;
  if (option.newRegionsConfig?.usdPrice?.currencyCode === "USD") return moneyToMicros(option.newRegionsConfig.usdPrice);
  const us = option.regionalPricingAndAvailabilityConfigs?.find((config) => config.regionCode === "US");
  return us?.price.currencyCode === "USD" ? moneyToMicros(us.price) : null;
}

/** For the difference report (comparePlayCatalog): one row per Play product, priced in USD. */
export function toCatalogProduct(product: PlayOneTimeProduct): PlayCatalogProduct {
  const option = sellingOption(product);
  const micros = productUsdMicros(product);
  return {
    productId: product.productId,
    status: option?.state === "ACTIVE" ? "active" : "inactive",
    priceMicros: micros,
    currency: micros === null ? null : "USD",
  };
}

/** The product as Google should store it, priced for every region from Google's own conversion. */
export function buildOneTimeProduct(
  plan: CatalogPlan,
  productId: string,
  conversion: PlayPriceConversion,
  packageName: string,
  existing?: PlayOneTimeProduct,
): PlayOneTimeProduct {
  const buy: PlayPurchaseOption = {
    purchaseOptionId: BUY_OPTION_ID,
    buyOption: { legacyCompatible: true, multiQuantityEnabled: false },
    regionalPricingAndAvailabilityConfigs: Object.entries(conversion.regionPrices)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([regionCode, price]) => ({ regionCode, price, availability: "AVAILABLE" as const })),
    newRegionsConfig: { usdPrice: conversion.usdPrice, eurPrice: conversion.eurPrice, availability: "AVAILABLE" },
  };
  // Keep any other purchase option someone added by hand; only "buy" is managed here.
  const others = (existing?.purchaseOptions ?? [])
    .filter((option) => option.purchaseOptionId !== BUY_OPTION_ID)
    .map((option) => {
      const rest: PlayPurchaseOption = { ...option };
      delete rest.state; // output-only field
      // Only one buy option may be legacy compatible: ours.
      return rest.buyOption?.legacyCompatible ? { ...rest, buyOption: { ...rest.buyOption, legacyCompatible: false } } : rest;
    });
  return {
    packageName,
    productId,
    listings: [{ languageCode: LANGUAGE, title: playTitle(plan), description: playDescription(plan) }],
    purchaseOptions: [buy, ...others],
  };
}

export interface PlannedUpsert {
  plan: CatalogPlan;
  productId: string;
  /** Price for Play in US cents (site price plus any markup). */
  usdCents: number;
  reason: "missing" | "price" | "listing";
}

export interface PlaySyncPlan {
  upserts: PlannedUpsert[];
  /** Existing products, correct already, whose "buy" option is not active. */
  activate: PlayPurchaseOptionRef[];
  /** Active products whose plan is no longer for sale (only with deactivateUnlisted). */
  deactivate: PlayPurchaseOptionRef[];
  unchanged: number;
  /** Plan slugs that cannot become a Play product ID. */
  skipped: string[];
  /** With cost pricing: plan slugs left out because they have no supplier cost. */
  missingCost?: string[];
  /** With a catalogue: published plans left out because they are not in it. */
  notInCatalogue?: number;
  /** With a catalogue and deleteUnlisted: products to delete (deactivated first). Permanent. */
  delete?: PlayPurchaseOptionRef[];
}

export interface PlaySyncOptions {
  markupPercent?: number;
  /** Price from the supplier cost so each sale nets at least the minimum after Google's fee. */
  costPricing?: CostPricing;
  /** Also deactivate products for archived or removed plans. Default false. */
  deactivateUnlisted?: boolean;
  /** Only these product IDs are synced (the Play catalogue); other plans are left out. */
  catalogue?: ReadonlySet<string>;
  /** With catalogue: DELETE products that are not in it. Permanent; IDs cannot be reused. */
  deleteUnlisted?: boolean;
}

export function planPlaySync(
  plans: readonly CatalogPlan[],
  products: readonly PlayOneTimeProduct[],
  options: PlaySyncOptions = {},
): PlaySyncPlan {
  const byId = new Map(products.map((product) => [product.productId, product]));
  const result: PlaySyncPlan = { upserts: [], activate: [], deactivate: [], unchanged: 0, skipped: [] };
  const forSale = new Set<string>();

  for (const plan of [...plans].sort((a, b) => a.slug.localeCompare(b.slug))) {
    if (plan.status !== "published") continue;
    const productId = playProductIdForSlug(plan.slug);
    if (!productId) {
      result.skipped.push(plan.slug);
      continue;
    }
    if (forSale.has(productId)) continue;
    if (options.catalogue && !options.catalogue.has(productId)) {
      result.notInCatalogue = (result.notInCatalogue ?? 0) + 1;
      continue;
    }
    forSale.add(productId);
    const micros = playPriceMicrosForPlan(plan, { markupPercent: options.markupPercent, costPricing: options.costPricing });
    if (micros === null) {
      (result.missingCost ??= []).push(plan.slug);
      continue;
    }
    const usdCents = micros / 10_000;
    const existing = byId.get(productId);
    if (!existing) {
      result.upserts.push({ plan, productId, usdCents, reason: "missing" });
      continue;
    }
    const option = sellingOption(existing);
    if (productUsdMicros(existing) !== usdCents * 10_000) {
      result.upserts.push({ plan, productId, usdCents, reason: "price" });
      continue;
    }
    const listing = existing.listings?.find((entry) => entry.languageCode === LANGUAGE);
    if (!listing || listing.title !== playTitle(plan) || listing.description !== playDescription(plan) || !option?.buyOption?.legacyCompatible) {
      result.upserts.push({ plan, productId, usdCents, reason: "listing" });
      continue;
    }
    if (option.state !== "ACTIVE") {
      result.activate.push({ productId, purchaseOptionId: option.purchaseOptionId });
      continue;
    }
    result.unchanged += 1;
  }

  if (options.catalogue && options.deleteUnlisted) {
    result.delete = products
      .filter((product) => !options.catalogue!.has(product.productId))
      .map((product) => ({ productId: product.productId, purchaseOptionId: sellingOption(product)?.purchaseOptionId ?? BUY_OPTION_ID }))
      .sort((a, b) => a.productId.localeCompare(b.productId));
  }

  if (options.deactivateUnlisted) {
    for (const product of products) {
      if (forSale.has(product.productId)) continue;
      const option = sellingOption(product);
      if (option?.state === "ACTIVE") result.deactivate.push({ productId: product.productId, purchaseOptionId: option.purchaseOptionId });
    }
  }
  return result;
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export interface PlaySyncReport {
  created: number;
  updated: number;
  activated: number;
  deactivated: number;
  /** Present only when products were deleted. */
  deleted?: number;
  failed: { productId: string; error: string }[];
}

interface ApplyDeps {
  client: Pick<
    import("@/lib/play-billing/google-api").PlayCatalogClient,
    "packageName" | "convertRegionPrices" | "upsertOneTimeProducts" | "setPurchaseOptionStates" | "deleteOneTimeProducts"
  >;
  existing: ReadonlyMap<string, PlayOneTimeProduct>;
  log?: (line: string) => void;
  sleep?: (ms: number) => Promise<void>;
  /** Pause between batches, to stay well inside Google's quota. Default 500 ms. */
  pauseMs?: number;
}

const retryable = (error: unknown) => {
  const status = (error as { status?: number })?.status;
  return status === undefined || status === 429 || status >= 500;
};

async function withRetry<T>(label: string, run: () => Promise<T>, deps: ApplyDeps): Promise<T> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= 5 || !retryable(error)) throw error;
      deps.log?.(`${label}: temporary error, retrying (${attempt}/4)`);
      await sleep(1000 * 2 ** attempt);
    }
  }
}

/**
 * Writes the plan to Google: prices converted once per distinct price,
 * products created/updated 100 at a time, then their "buy" option activated.
 * Safe to run again: products are upserted and already-correct ones are left out of the plan.
 */
export async function applyPlaySync(plan: PlaySyncPlan, deps: ApplyDeps): Promise<PlaySyncReport> {
  const log = deps.log ?? (() => {});
  const sleep = deps.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const pause = () => sleep(deps.pauseMs ?? 500);
  const report: PlaySyncReport = { created: 0, updated: 0, activated: 0, deactivated: 0, failed: [] };
  const conversions = new Map<number, PlayPriceConversion>();
  const toActivate: PlayPurchaseOptionRef[] = [...plan.activate];

  // Deletions first: they free catalogue slots for the products created below.
  for (const batch of chunk(plan.delete ?? [], 100)) {
    try {
      const remove = deps.client.deleteOneTimeProducts;
      if (!remove) throw new Error("This Play client cannot delete products");
      // Deactivate first, then delete. Deactivating an inactive option is harmless.
      await withRetry("deactivate before delete", () => deps.client.setPurchaseOptionStates(batch, "inactive"), deps).catch(() => undefined);
      await withRetry("delete products", () => remove.call(deps.client, batch.map((ref) => ref.productId)), deps);
      report.deleted = (report.deleted ?? 0) + batch.length;
      log(`Deleted ${batch.length} products (${report.deleted} so far).`);
    } catch (error) {
      for (const ref of batch) report.failed.push({ productId: ref.productId, error: error instanceof Error ? error.message : String(error) });
    }
    await pause();
  }
  if ((plan.delete?.length ?? 0) > 0 && report.failed.length > 0) {
    log("Some deletions failed: nothing is created, so the catalogue never goes over the limit. Fix and run again.");
    return report;
  }

  for (const batch of chunk(plan.upserts, 100)) {
    // Google's regions version must be the same for the whole batch: group by it.
    const built: { item: PlannedUpsert; product: PlayOneTimeProduct; version: string }[] = [];
    for (const item of batch) {
      try {
        let conversion = conversions.get(item.usdCents);
        if (!conversion) {
          conversion = await withRetry(`price ${item.usdCents}`, () => deps.client.convertRegionPrices(usdMoney(item.usdCents)), deps);
          conversions.set(item.usdCents, conversion);
        }
        const product = buildOneTimeProduct(item.plan, item.productId, conversion, deps.client.packageName, deps.existing.get(item.productId));
        built.push({ item, product, version: conversion.regionsVersion });
      } catch (error) {
        report.failed.push({ productId: item.productId, error: error instanceof Error ? error.message : String(error) });
      }
    }
    const byVersion = new Map<string, typeof built>();
    for (const entry of built) byVersion.set(entry.version, [...(byVersion.get(entry.version) ?? []), entry]);
    for (const [version, entries] of byVersion) {
      try {
        const saved = await withRetry("save products", () => deps.client.upsertOneTimeProducts(entries.map((e) => e.product), version), deps);
        entries.forEach((entry, index) => {
          if (entry.item.reason === "missing") report.created += 1;
          else report.updated += 1;
          const option = saved[index] ? sellingOption(saved[index]!) : undefined;
          if (option?.state !== "ACTIVE") toActivate.push({ productId: entry.item.productId, purchaseOptionId: BUY_OPTION_ID });
        });
        log(`Saved ${entries.length} products (${report.created} created, ${report.updated} updated so far).`);
      } catch (error) {
        for (const entry of entries) {
          report.failed.push({ productId: entry.item.productId, error: error instanceof Error ? error.message : String(error) });
        }
      }
      await pause();
    }
  }

  for (const [refs, state] of [
    [toActivate, "active"],
    [plan.deactivate, "inactive"],
  ] as const) {
    for (const batch of chunk(refs, 100)) {
      try {
        await withRetry(`set ${state}`, () => deps.client.setPurchaseOptionStates(batch, state), deps);
        if (state === "active") report.activated += batch.length;
        else report.deactivated += batch.length;
        log(`${state === "active" ? "Activated" : "Deactivated"} ${batch.length} products.`);
      } catch (error) {
        for (const ref of batch) report.failed.push({ productId: ref.productId, error: error instanceof Error ? error.message : String(error) });
      }
      await pause();
    }
  }
  return report;
}
