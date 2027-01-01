/**
 * Google Play products for the Android app.
 *
 *   npm run play:sync  -- [--apply] [--markup 15] [--limit 20] [--only esim_fr_3_30,...] [--deactivate-unlisted]
 *                         [--pricing cost --fee 0.30 --min-net 1.00]
 *                         [--catalogue [file]] [--delete-unlisted [--delete-limit 10] [--delete-only]]
 *   npm run play:select -- [--from-json plans.json] [--out lib/play-billing/play-catalogue.json] [--limit 1000]
 *   npm run play:check -- [--markup 15]
 *   npm run play:csv   -- --out play-products.csv [--markup 15] [--fx 1]   (legacy import format)
 *
 * sync   Creates, re-prices and activates one Play "one-time product" per plan
 *        for sale, through the Play Developer API (Play Console has no CSV
 *        import for one-time products). WITHOUT --apply it only prints what it
 *        would do. Prices: the site price in USD (plus --markup), converted by
 *        Google for every country. Safe to run again; it only touches what differs.
 *        --limit N     only the first N changes (try a small batch first)
 *        --only a,b    only these product IDs
 *        --deactivate-unlisted  also deactivate products whose plan is no longer for sale
 *        --catalogue [file]  only the product IDs in the Play catalogue file
 *                      (default lib/play-billing/play-catalogue.json); other plans are left out
 *        --delete-unlisted  with --catalogue: DELETE Play products that are not in it,
 *                      before anything is created. PERMANENT: deleted IDs can never be reused.
 *        --delete-limit N  delete at most N (a pilot)
 *        --delete-only     only delete: create, re-price or activate nothing
 *
 * select Chooses the plans for the Play catalogue (lib/play-billing/selection.ts:
 *        every destination (by destination name, as on the website), up to 4 plans each: about 5, 10, 15 and 20 GB,
 *        validity closest to 15 days, no daily or unlimited plans; up to --limit) and
 *        writes their product IDs to the catalogue file. Changes nothing in Play.
 *
 * Plans are read from the database in DATABASE_URL (read-only SELECT; no
 * migration, no write), or from a JSON file with --from-json <file>
 * ([{ slug, name, priceMinor, currency, status }]).
 * The check also reads the app's products from the Google Play Developer API
 * with the service account in GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (read-only list).
 *
 * --markup  percentage added to the site price for Play (default 0)
 * --pricing cost   price from the supplier cost instead of the site price:
 *           (cost + min-net) / (1 - fee), rounded up to .49 or .99.
 *           --fee     Google's service fee, 0.15 (default; needs the reduced-fee
 *                     programme enrolment) or 0.30. "15" / "30" also work.
 *           --min-net minimum profit per sale after the fee, in USD (default 1.00).
 *                     "--min-net tiers" uses the website's minimum profit: $1.50 when
 *                     the base price is under $5, $3.00 from $5 up (the live rule).
 *           Taxes (VAT/GST) and withholding taxes are not included.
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
      .select({ slug: plans.slug, name: plans.name, priceMinor: plans.priceMinor, currency: plans.currency, status: plans.status, costMinor: plans.costMinor, dataMb: plans.dataMb, validityDays: plans.validityDays })
      .from(plans)
      .where(eq(plans.isDemo, false));
  } finally {
    await handle.close();
  }
}

async function main(): Promise<void> {
  const { command, args } = parseArgs(process.argv.slice(2));
  const { buildPlayProductsCsv, comparePlayCatalog } = await import("@/lib/play-billing/catalog");
  const { DEFAULT_PLAY_FEE_RATE, DEFAULT_PLAY_MIN_NET_MINOR, costBasedPriceCents, netAfterPlayFeeCents } = await import("@/lib/play-billing/catalog");
  const pricing = typeof args.pricing === "string" ? args.pricing : "site";
  if (pricing !== "site" && pricing !== "cost") throw new Error("--pricing must be site or cost.");
  const feeArg = numberArg(args, "fee", DEFAULT_PLAY_FEE_RATE);
  const feeRate = feeArg > 1 ? feeArg / 100 : feeArg;
  const costPricing =
    pricing === "cost"
      ? args["min-net"] === "tiers"
        ? { feeRate, tieredNet: true }
        : { feeRate, minNetMinor: Math.round(numberArg(args, "min-net", DEFAULT_PLAY_MIN_NET_MINOR / 100) * 100) }
      : undefined;
  if (costPricing) costBasedPriceCents(0, costPricing); // validates the fee before anything runs
  const options = { markupPercent: numberArg(args, "markup", 0), exchangeRate: numberArg(args, "fx", 1), costPricing };
  const catalogueFile = typeof args.catalogue === "string" ? args.catalogue : "lib/play-billing/play-catalogue.json";

  if (command === "select") {
    const { selectPlayCatalogueByDestinationName, PLAY_CATALOGUE_LIMIT } = await import("@/lib/play-billing/selection");
    const { playProductIdForSlug } = await import("@/lib/play-billing/products");
    const plans = await loadPlans(args);
    const selection = selectPlayCatalogueByDestinationName(plans, { limit: numberArg(args, "limit", PLAY_CATALOGUE_LIMIT) });
    const productIds = selection.slugs.map((slug) => playProductIdForSlug(slug)).filter((id): id is string => id !== null);
    const out = typeof args.out === "string" ? args.out : catalogueFile;
    writeFileSync(
      out,
      JSON.stringify({ note: "Written by npm run play:select. See lib/play-billing/selection.ts.", count: productIds.length, productIds }, null, 2) + "\n",
      "utf8",
    );
    console.log(JSON.stringify({ selected: productIds.length, destinations: selection.destinations.length, stoppedAt: selection.stoppedAt, fewerThanFour: selection.fewer }, null, 2));
    console.log(`Wrote ${productIds.length} product IDs to ${out}.`);
    return;
  }

  if (command === "csv") {
    const out = typeof args.out === "string" ? args.out : "play-products.csv";
    const result = buildPlayProductsCsv(await loadPlans(args), options);
    writeFileSync(out, result.csv, "utf8");
    console.log(`Wrote ${result.rows} products to ${out}.`);
    if (result.skipped.length) console.log(`Skipped (no valid product ID): ${result.skipped.join(", ")}`);
    return;
  }

  if (command === "sync") {
    const { createPlayCatalogClient } = await import("@/lib/play-billing/google-api");
    const { applyPlaySync, planPlaySync } = await import("@/lib/play-billing/one-time-products");
    const client = createPlayCatalogClient();
    if (!client) throw new Error("Set GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (the service account key) first.");
    const plans = await loadPlans(args);
    const existing = await client.listOneTimeProducts();
    const useCatalogue = args.catalogue !== undefined;
    if (args["delete-unlisted"] === true && !useCatalogue) throw new Error("--delete-unlisted needs --catalogue.");
    const catalogue = useCatalogue
      ? new Set((JSON.parse(readFileSync(catalogueFile, "utf8")) as { productIds: string[] }).productIds)
      : undefined;
    const plan = planPlaySync(plans, existing, {
      markupPercent: options.markupPercent,
      costPricing,
      deactivateUnlisted: args["deactivate-unlisted"] === true,
      catalogue,
      deleteUnlisted: args["delete-unlisted"] === true,
    });
    const toDeleteAll = plan.delete?.length ?? 0;
    if (args["delete-limit"] !== undefined && plan.delete) plan.delete = plan.delete.slice(0, numberArg(args, "delete-limit", 0));
    if (args["delete-only"] === true) {
      plan.upserts = [];
      plan.activate = [];
      plan.deactivate = [];
    }
    if (typeof args.only === "string") {
      const only = new Set(args.only.split(",").map((id) => id.trim()));
      plan.upserts = plan.upserts.filter((item) => only.has(item.productId));
      plan.activate = plan.activate.filter((ref) => only.has(ref.productId));
      plan.deactivate = plan.deactivate.filter((ref) => only.has(ref.productId));
    }
    if (args.limit !== undefined) {
      const max = numberArg(args, "limit", 0);
      plan.upserts = plan.upserts.slice(0, max);
      plan.activate = plan.activate.slice(0, Math.max(0, max - plan.upserts.length));
      plan.deactivate = plan.deactivate.slice(0, Math.max(0, max - plan.upserts.length - plan.activate.length));
    }
    const count = (reason: string) => plan.upserts.filter((item) => item.reason === reason).length;
    console.log(
      JSON.stringify(
        {
          plansForSale: plans.filter((p) => p.status === "published").length,
          playProductsNow: existing.length,
          toCreate: count("missing"),
          toUpdatePrice: count("price"),
          toUpdateListing: count("listing"),
          toActivate: plan.activate.length,
          toDeactivate: plan.deactivate.length,
          alreadyCorrect: plan.unchanged,
          skippedNoValidId: plan.skipped.length,
          ...(catalogue
            ? {
                catalogueSize: catalogue.size,
                plansNotInCatalogue: plan.notInCatalogue ?? 0,
                productsNotInCatalogue: existing.filter((product) => !catalogue.has(product.productId)).length,
                toDelete: plan.delete?.length ?? 0,
                ...(toDeleteAll !== (plan.delete?.length ?? 0) ? { toDeleteWithoutLimit: toDeleteAll } : {}),
              }
            : {}),
          ...(costPricing
            ? {
                pricing: `cost: (cost + ${costPricing.minNetMinor === undefined ? "1.50 or 3.00" : (costPricing.minNetMinor / 100).toFixed(2)}) / (1 - ${costPricing.feeRate}), rounded up to .49/.99; taxes not included`,
                skippedNoCost: plan.missingCost?.length ?? 0,
              }
            : {}),
        },
        null,
        2,
      ),
    );
    const examples = numberArg(args, "examples", 20);
    const usd = (cents: number) => "USD " + (cents / 100).toFixed(2);
    if (costPricing) console.log(["reason", "productId", "cost", "website", "play", "net after fee", "name"].join("\t"));
    for (const item of plan.upserts.slice(0, examples)) {
      const cost = item.plan.costMinor;
      console.log(
        (costPricing && typeof cost === "number"
          ? [item.reason, item.productId, usd(cost), usd(item.plan.priceMinor), usd(item.usdCents), usd(netAfterPlayFeeCents(item.usdCents, cost, costPricing.feeRate)), item.plan.name]
          : [item.reason, item.productId, usd(item.usdCents), item.plan.name]
        ).join("\t"),
      );
    }
    if (plan.upserts.length > examples) console.log(`... and ${plan.upserts.length - examples} more.`);
    for (const ref of (plan.delete ?? []).slice(0, examples)) console.log(["delete", ref.productId].join("\t"));
    if ((plan.delete?.length ?? 0) > examples) console.log(`... and ${plan.delete!.length - examples} more to delete.`);
    if (args.apply !== true) {
      console.log("Dry run: nothing was changed in Google Play. Add --apply to make these changes.");
      return;
    }
    const report = await applyPlaySync(plan, {
      client,
      existing: new Map(existing.map((product) => [product.productId, product])),
      log: (line) => console.log(line),
    });
    console.log(JSON.stringify({ ...report, failed: report.failed.length }, null, 2));
    for (const failure of report.failed.slice(0, 50)) console.log(["FAILED", failure.productId, failure.error].join("\t"));
    if (report.failed.length > 0) process.exitCode = 1;
    return;
  }

  if (command === "check") {
    const { createPlayCatalogClient } = await import("@/lib/play-billing/google-api");
    const { toCatalogProduct } = await import("@/lib/play-billing/one-time-products");
    const client = createPlayCatalogClient();
    if (!client) throw new Error("Set GOOGLE_PLAY_SERVICE_ACCOUNT_JSON to read the products from Google Play.");
    const plans = await loadPlans(args);
    const products = (await client.listOneTimeProducts()).map(toCatalogProduct);
    const currency = typeof args.currency === "string" ? args.currency : "USD";
    const differences = comparePlayCatalog(plans, products, { ...options, playCurrency: currency });
    const counts = differences.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.kind]: (acc[d.kind] ?? 0) + 1 }), {});
    console.log(JSON.stringify({ plansForSale: plans.filter((p) => p.status === "published").length, playProducts: products.length, differences: counts }, null, 2));
    if (differences.length > 0) console.log("Fix: npm run play:sync -- --apply (add --deactivate-unlisted to also switch off products no longer for sale).");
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

  throw new Error('Usage: play-billing-products.ts sync|check|csv [options] (see the comment at the top of the file)');
}

main().catch((error: unknown) => {
  console.error("Play products:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
