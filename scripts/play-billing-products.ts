/**
 * Google Play products for the Android app: bulk-import CSV and site <-> Play check.
 *
 *   npm run play:csv   -- --out play-products.csv [--markup 15] [--fx 1]
 *   npm run play:check -- [--markup 15] [--fx 1] [--currency USD] [--missing-csv missing.csv]
 *
 * Plans are read from the database in DATABASE_URL (read-only SELECT; no
 * migration, no write), or from a JSON file with --from-json <file>
 * ([{ slug, name, priceMinor, currency, status }]).
 * The check also reads the app's products from the Google Play Developer API
 * with the service account in GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (read-only list).
 *
 * --markup  percentage added to the site price for Play (default 0)
 * --fx      multiplier from the site currency (USD) to the Play default currency (default 1)
 *
 * `check` exits with code 1 when anything differs, so it can run in a schedule.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { CatalogPlan } from "@/lib/play-billing/catalog";

type Args = Record<string, string | true>;

function parseArgs(argv: string[]): { command: string; args: Args } {
  const [command = "", ...rest] = argv;
  const args: Args = {};
  for (let i = 0; i < rest.length; i += 1) {
    const key = rest[i]!;
    if (!key.startsWith("--")) continue;
    const next = rest[i + 1];
    if (next && !next.startsWith("--")) {
      args[key.slice(2)] = next;
      i += 1;
    } else {
      args[key.slice(2)] = true;
    }
  }
  return { command, args };
}

function numberArg(args: Args, name: string, fallback: number): number {
  const value = args[name];
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`--${name} must be a non-negative number`);
  return parsed;
}

async function loadPlans(args: Args): Promise<CatalogPlan[]> {
  if (typeof args["from-json"] === "string") {
    return JSON.parse(readFileSync(args["from-json"], "utf8")) as CatalogPlan[];
  }
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("Set DATABASE_URL (read-only use) or pass --from-json <file>.");
  const { createDatabase } = await import("@/lib/db/client");
  const { plans } = await import("@/lib/db/schema");
  const { eq } = await import("drizzle-orm");
  const handle = await createDatabase({ connectionString: url });
  try {
    return await handle.db
      .select({ slug: plans.slug, name: plans.name, priceMinor: plans.priceMinor, currency: plans.currency, status: plans.status })
      .from(plans)
      .where(eq(plans.isDemo, false));
  } finally {
    await handle.close();
  }
}

async function main(): Promise<void> {
  const { command, args } = parseArgs(process.argv.slice(2));
  const { buildPlayProductsCsv, comparePlayCatalog } = await import("@/lib/play-billing/catalog");
  const options = { markupPercent: numberArg(args, "markup", 0), exchangeRate: numberArg(args, "fx", 1) };

  if (command === "csv") {
    const out = typeof args.out === "string" ? args.out : "play-products.csv";
    const result = buildPlayProductsCsv(await loadPlans(args), options);
    writeFileSync(out, result.csv, "utf8");
    console.log(`Wrote ${result.rows} products to ${out}.`);
    if (result.skipped.length) console.log(`Skipped (no valid product ID): ${result.skipped.join(", ")}`);
    return;
  }

  if (command === "check") {
    const { createPlayBillingClient } = await import("@/lib/play-billing/google-api");
    const client = createPlayBillingClient();
    if (!client) throw new Error("Set GOOGLE_PLAY_SERVICE_ACCOUNT_JSON to read the products from Google Play.");
    const plans = await loadPlans(args);
    const products = (await client.listInAppProducts()).map((product) => ({
      productId: product.sku,
      status: product.status ?? "inactive",
      priceMicros: product.defaultPrice?.priceMicros ? Number(product.defaultPrice.priceMicros) : null,
      currency: product.defaultPrice?.currency ?? null,
    }));
    const currency = typeof args.currency === "string" ? args.currency : "USD";
    const differences = comparePlayCatalog(plans, products, { ...options, playCurrency: currency });
    const counts = differences.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.kind]: (acc[d.kind] ?? 0) + 1 }), {});
    console.log(JSON.stringify({ plansForSale: plans.filter((p) => p.status === "published").length, playProducts: products.length, differences: counts }, null, 2));
    for (const d of differences) console.log(`${d.kind}\t${d.productId ?? "-"}\t${d.planSlug ?? "-"}\t${d.detail}`);
    if (typeof args["missing-csv"] === "string") {
      const missing = new Set(differences.filter((d) => d.kind === "missing_in_play").map((d) => d.planSlug));
      const result = buildPlayProductsCsv(plans.filter((p) => missing.has(p.slug)), options);
      writeFileSync(args["missing-csv"], result.csv, "utf8");
      console.log(`Wrote ${result.rows} missing products to ${args["missing-csv"]}.`);
    }
    if (differences.length > 0) process.exitCode = 1;
    return;
  }

  throw new Error('Usage: play-billing-products.ts csv|check [options] (see the comment at the top of the file)');
}

main().catch((error: unknown) => {
  console.error("Play products:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
