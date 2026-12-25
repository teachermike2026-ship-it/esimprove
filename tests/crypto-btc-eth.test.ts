/**
 * Bitcoin and Ethereum at checkout. Everything here is simulated: no real
 * price, blockchain, supplier or payment service is contacted.
 */
import { createHash } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { DatabaseHandle } from "@/lib/db/client";
import { cryptoPayments, orders } from "@/lib/db/schema";
import { addCartItem, getOrCreateCart } from "@/lib/cart";
import { createCheckout } from "@/lib/checkout";
import {
  CRYPTO_ASSETS,
  CRYPTO_ASSET_KEYS,
  NATIVE_WALLETS,
  cryptoAssetByChain,
  isCryptoTxHash,
  type NativeAssetKey,
} from "@/lib/payments/crypto/assets";
import { CRYPTO_PAYMENT_CONSTANTS } from "@/lib/payments/crypto/config";
import type { TransferVerification } from "@/lib/payments/crypto/bnb-verifier";
import type { ExplorerScanResult, TokenTransfer } from "@/lib/payments/crypto/explorer-provider";
import { BitcoinChain, EthereumChain, type NativeChain } from "@/lib/payments/crypto/native-chains";
import { getCryptoPaymentByOrderId, monitorCryptoPayments, verifyCryptoPayment } from "@/lib/payments/crypto/payment-service";
import { fetchUsdRateCents, generateNativeAmount } from "@/lib/payments/crypto/quote";
import { dictionaries } from "@/lib/i18n/dictionaries";
import { legalDoc } from "@/lib/legal-content";
import { makeTestDb } from "./helpers/db";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const MIN = 60_000;

function priceFetch(prices: { coinbase?: string; kraken?: string; bitstamp?: string }): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("coinbase")) return prices.coinbase ? json({ data: { amount: prices.coinbase } }) : json({}, 500);
    if (url.includes("kraken")) return prices.kraken ? json({ result: { X: { c: [prices.kraken, "1"] } } }) : json({}, 500);
    if (url.includes("bitstamp")) return prices.bitstamp ? json({ last: prices.bitstamp }) : json({}, 500);
    throw new Error(`Unexpected request: ${url}`);
  }) as typeof fetch;
}

function bech32Valid(address: string): boolean {
  const alphabet = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
  const values = [3, 3, 0, 2, 3, ...[...address.slice(3)].map((c) => alphabet.indexOf(c))];
  let check = 1;
  for (const value of values) {
    const top = check >>> 25;
    check = ((check & 0x1ffffff) << 5) ^ value;
    [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => {
      if ((top >>> i) & 1) check ^= g;
    });
  }
  return check === 1;
}

describe("the coins", () => {
  it("uses the owner's addresses, and the Bitcoin address has a valid checksum", () => {
    expect(NATIVE_WALLETS.btc).toBe("bc1qql7xvwgne37xk4wfwgk2pgkw8s9fkl6wdahgtv");
    expect(bech32Valid(NATIVE_WALLETS.btc)).toBe(true);
    expect(NATIVE_WALLETS.eth).toBe(CRYPTO_PAYMENT_CONSTANTS.defaultWallet);
  });

  it("recognises each coin by its stored chain and its transaction ID format", () => {
    for (const key of CRYPTO_ASSET_KEYS) expect(cryptoAssetByChain(CRYPTO_ASSETS[key].chainId).key).toBe(key);
    const id = "a".repeat(64);
    expect(isCryptoTxHash("btc", id)).toBe(true);
    expect(isCryptoTxHash("btc", `0x${id}`)).toBe(false);
    expect(isCryptoTxHash("eth", `0x${id}`)).toBe(true);
    expect(isCryptoTxHash("eth", id)).toBe(false);
  });
});

describe("market price", () => {
  it("averages the two closest exchanges and ignores a broken one", async () => {
    expect(await fetchUsdRateCents("btc", priceFetch({ coinbase: "50000", kraken: "50100", bitstamp: "1" }))).toBe(5005000n);
    expect(await fetchUsdRateCents("eth", priceFetch({ coinbase: "1600", bitstamp: "1602" }))).toBe(160100n);
  });

  it("refuses a single, disagreeing or invalid price", async () => {
    await expect(fetchUsdRateCents("btc", priceFetch({ kraken: "50000" }))).rejects.toThrow();
    await expect(fetchUsdRateCents("btc", priceFetch({ coinbase: "50000", kraken: "60000" }))).rejects.toThrow();
    await expect(fetchUsdRateCents("btc", priceFetch({ coinbase: "0", kraken: "-1", bitstamp: "x" }))).rejects.toThrow();
  });
});

describe("amounts", () => {
  it("converts exactly, rounds up and adds only a tiny identifier", () => {
    // 10 USD at 50,000 USD = 20,000 satoshi.
    expect(generateNativeAmount("btc", 1000, "USD", 5_000_000n, () => 7)).toMatchObject({
      amountRaw: 20_007n,
      amountUsdt: "0.00020007",
    });
    expect(generateNativeAmount("btc", 1000, "USD", 3_000_000n, () => 1).amountRaw).toBe(33_335n);
    // 10 USD at 1,600 USD = 0.00625 ETH.
    expect(generateNativeAmount("eth", 1000, "USD", 160_000n, () => 42)).toMatchObject({
      amountRaw: 6_250_420_000_000_000n,
      amountUsdt: "0.00625042",
    });
  });

  it("refuses other currencies, empty totals and unusable prices", () => {
    expect(() => generateNativeAmount("btc", 1000, "EUR", 5_000_000n)).toThrow();
    expect(() => generateNativeAmount("btc", 0, "USD", 5_000_000n)).toThrow();
    expect(() => generateNativeAmount("eth", 1000, "USD", 0n)).toThrow();
    expect(() => generateNativeAmount("btc", 1, "USD", 5_000_000n)).toThrow(/smallest Bitcoin/);
  });
});

const TXID = "1".repeat(64);
const btcTx = (value: number, confirmed: boolean, extra: object[] = [], txid = TXID) => ({
  txid,
  vin: [{ prevout: { scriptpubkey_address: "bc1qsender" } }],
  vout: [{ scriptpubkey_address: "bc1qchange", value: 999 }, { scriptpubkey_address: NATIVE_WALLETS.btc, value }, ...extra],
  status: confirmed ? { confirmed: true, block_height: 100, block_time: 1_800_000_000 } : { confirmed: false },
});

function btcChain(routes: Record<string, () => Response>) {
  return new BitcoinChain(
    NATIVE_WALLETS.btc,
    (async (input: RequestInfo | URL) => {
      const route = routes[String(input)];
      if (!route) throw new Error("connection refused");
      return route();
    }) as typeof fetch,
    ["https://a.test", "https://b.test"],
  );
}

describe("Bitcoin", () => {
  const expected = { amountRaw: 20_007n, requiredConfirmations: 1, now: new Date(1_800_000_500_000) };

  it("waits while unconfirmed and accepts the exact amount after one block", async () => {
    const waiting = await btcChain({ [`https://a.test/tx/${TXID}`]: () => json(btcTx(20_007, false)) }).verify(TXID, expected);
    expect(waiting).toMatchObject({ outcome: "confirming", confirmations: 0 });
    const paid = await btcChain({
      [`https://a.test/tx/${TXID}`]: () => json(btcTx(20_007, true)),
      "https://a.test/blocks/tip/height": () => json(100),
    }).verify(TXID, expected);
    expect(paid).toMatchObject({ outcome: "verified", settlement: { confirmations: 1, valueRaw: "20007" } });
  });

  it("rejects a wrong amount and a transaction that pays the amount twice", async () => {
    const verify = (tx: object) => btcChain({ [`https://a.test/tx/${TXID}`]: () => json(tx) }).verify(TXID, expected);
    expect(await verify(btcTx(20_006, true))).toEqual({ outcome: "rejected", reason: "no_matching_transfer" });
    const twice = btcTx(20_007, true, [{ scriptpubkey_address: NATIVE_WALLETS.btc, value: 20_007 }]);
    expect(await verify(twice)).toEqual({ outcome: "rejected", reason: "ambiguous_transfer" });
  });

  it("says 'not found' only when every source agrees, and never on an outage", async () => {
    const missing = () => json({}, 404);
    expect(
      await btcChain({ [`https://a.test/tx/${TXID}`]: missing, [`https://b.test/tx/${TXID}`]: missing }).verify(TXID, expected),
    ).toEqual({ outcome: "rejected", reason: "transaction_not_found" });
    await expect(btcChain({ [`https://a.test/tx/${TXID}`]: missing }).verify(TXID, expected)).rejects.toThrow();
  });

  it("lists incoming payments from the second source when the first is down", async () => {
    const scan = await btcChain({
      [`https://b.test/address/${NATIVE_WALLETS.btc}/txs`]: () => json([btcTx(20_007, false)]),
    }).findTokenTransfers({ since: new Date(0) });
    expect(scan.transfers.map((t) => [t.hash, t.valueRaw])).toEqual([[TXID, "20007"]]);
  });
});

/** A small simulated Ethereum: one block per entry in `credits`. */
function ethChain(credits: Record<number, { direct?: bigint; hidden?: bigint }>, options: { chainId?: string; status?: string } = {}) {
  const latest = 1000;
  const calls: string[] = [];
  const balance = (block: number) =>
    Object.entries(credits).reduce((sum, [n, c]) => (Number(n) <= block ? sum + (c.direct ?? 0n) + (c.hidden ?? 0n) : sum), 5n);
  const hash = (block: number) => `0x${block.toString(16).padStart(64, "0")}`;
  const tx = (block: number) => ({
    hash: hash(block),
    from: "0x1111111111111111111111111111111111111111",
    to: NATIVE_WALLETS.eth.toLowerCase(),
    value: `0x${(credits[block]?.direct ?? 0n).toString(16)}`,
    blockNumber: `0x${block.toString(16)}`,
  });
  const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const { method, params } = JSON.parse(String(init?.body)) as { method: string; params: string[] };
    calls.push(method);
    const block = () => Number(params[params.length - 1]);
    const answer: Record<string, () => unknown> = {
      eth_chainId: () => options.chainId ?? "0x1",
      eth_blockNumber: () => `0x${latest.toString(16)}`,
      eth_getBalance: () => `0x${balance(block()).toString(16)}`,
      eth_getTransactionCount: () => "0x0",
      eth_getBlockByNumber: () => ({
        timestamp: `0x${(1_800_000_000 + Number(params[0]) * 12).toString(16)}`,
        transactions: credits[Number(params[0])]?.direct ? [tx(Number(params[0]))] : [],
      }),
      eth_getTransactionByHash: () => (credits[Number(params[0])] ? tx(Number(params[0])) : null),
      eth_getTransactionReceipt: () => ({ status: options.status ?? "0x1", blockNumber: `0x${Number(params[0]).toString(16)}` }),
    };
    return json({ jsonrpc: "2.0", id: 1, result: answer[method]!() });
  }) as typeof fetch;
  return { chain: new EthereumChain(NATIVE_WALLETS.eth, fetchImpl, ["https://node.test"]), calls, hash };
}

describe("Ethereum", () => {
  const since = new Date(0);

  it("finds each payment by the change in balance and downloads only those blocks", async () => {
    const { chain, calls, hash } = ethChain({ 910: { direct: 111n }, 955: { direct: 222n } });
    const scan = await chain.findTokenTransfers({ since, fromBlock: 850 });
    expect(scan.transfers.map((t) => [t.hash, t.valueRaw])).toEqual([[hash(910), "111"], [hash(955), "222"]]);
    expect(scan).toMatchObject({ truncated: false, scannedToBlock: 998 });
    expect(calls.filter((m) => m === "eth_getBlockByNumber")).toHaveLength(2);
  });

  it("marks money that arrives from inside a contract", async () => {
    const scan = await ethChain({ 900: { hidden: 77n } }).chain.findTokenTransfers({ since, fromBlock: 850 });
    expect(scan.transfers).toMatchObject([{ valueRaw: "77", viaContract: true }]);
  });

  it("needs the exact amount, a successful transaction, the right network and 12 confirmations", async () => {
    const verify = (chain: EthereumChain, hash: string, amountRaw = 111n) =>
      chain.verify(hash, { amountRaw, requiredConfirmations: 12, now: new Date() });
    const ok = ethChain({ 989: { direct: 111n } });
    expect(await verify(ok.chain, ok.hash(989))).toMatchObject({ outcome: "verified", settlement: { confirmations: 12 } });
    expect(await verify(ok.chain, ok.hash(989), 112n)).toEqual({ outcome: "rejected", reason: "no_matching_transfer" });
    const young = ethChain({ 990: { direct: 111n } });
    expect(await verify(young.chain, young.hash(990))).toMatchObject({ outcome: "confirming", confirmations: 11 });
    const failed = ethChain({ 900: { direct: 111n } }, { status: "0x0" });
    expect(await verify(failed.chain, failed.hash(900))).toEqual({ outcome: "rejected", reason: "failed_receipt" });
    const other = ethChain({ 900: { direct: 111n } }, { chainId: "0xa" });
    expect(await verify(other.chain, other.hash(900))).toEqual({ outcome: "rejected", reason: "wrong_network" });
  });
});

/** Stands in for a blockchain in the order tests. */
class FakeChain implements NativeChain {
  readonly name = "fake";
  transfers: TokenTransfer[] = [];
  answers = new Map<string, TransferVerification | Error>();
  async findTokenTransfers(): Promise<ExplorerScanResult> {
    return { transfers: this.transfers, pagesScanned: 1, truncated: false };
  }
  async verify(hash: string): Promise<TransferVerification> {
    const answer = this.answers.get(hash) ?? { outcome: "rejected" as const, reason: "transaction_not_found" as const };
    if (answer instanceof Error) throw answer;
    return answer;
  }
}

describe("orders paid with Bitcoin and Ethereum", () => {
  let handle: DatabaseHandle;
  let counter = 0;
  const savedEnv = { ...process.env };

  beforeAll(async () => {
    process.env.PAYMENT_WALLET = CRYPTO_PAYMENT_CONSTANTS.defaultWallet;
    process.env.PAYMENT_TOKEN_CONTRACT = CRYPTO_PAYMENT_CONSTANTS.tokenContract;
    process.env.PAYMENT_CHAIN_ID = "56";
    process.env.BNB_RPC_URL = "https://rpc.example.invalid";
    handle = await makeTestDb();
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => {
    process.env = savedEnv;
    await handle.close();
  });

  const prices = priceFetch({ coinbase: "50000", kraken: "50000", bitstamp: "50000" });

  async function place(asset: NativeAssetKey | "usdt", key = `btc-eth-order-${(counter += 1)}`) {
    vi.stubGlobal("fetch", prices);
    const cart = await getOrCreateCart(handle.db);
    const plan = await handle.db.query.plans.findFirst();
    await addCartItem(handle.db, cart.cartId, plan!.id, 1);
    const result = await createCheckout(handle.db, {
      cartToken: cart.token,
      idempotencyKey: key,
      paymentMethod: "crypto",
      cryptoAsset: asset,
    });
    return { result, payment: (await getCryptoPaymentByOrderId(handle.db, result.orderId))! };
  }

  const hashFor = (id: string) => createHash("sha256").update(id).digest("hex");
  const orderOf = async (id: string) => (await handle.db.select().from(orders).where(eq(orders.id, id)))[0]!;

  function transfer(hash: string, valueRaw: string, at: Date, extra: Partial<TokenTransfer> = {}): TokenTransfer {
    return { hash, from: "x", to: "", contractAddress: "native", valueRaw, blockNumber: 5, timestamp: at, ...extra };
  }
  function verified(hash: string, valueRaw: string, blockTime: Date): TransferVerification {
    return {
      outcome: "verified",
      settlement: { txHash: hash, fromAddress: "x", toAddress: "", valueRaw, blockNumber: 5, confirmations: 20, blockTime },
    };
  }

  it("stores the coin, the owner's address, the amount and the price used", async () => {
    const { payment, result } = await place("btc");
    expect(payment).toMatchObject({
      chainId: 0,
      tokenContract: "native",
      receivingAddress: NATIVE_WALLETS.btc,
      paymentAsset: "Bitcoin (BTC)",
    });
    expect(payment.metadata).toMatchObject({ usdRateCents: "5000000" });
    const base = Math.ceil((payment.originalAmountMinor * 1e8) / 5_000_000);
    expect(Number(payment.amountRaw)).toBeGreaterThan(base);
    expect(Number(payment.amountRaw)).toBeLessThanOrEqual(base + 50);
    expect(result.redirectUrl).toContain("/checkout/crypto/");
  });

  it("creates no order when there is no reliable price", async () => {
    const before = (await handle.db.select().from(orders)).length;
    const cart = await getOrCreateCart(handle.db);
    const plan = await handle.db.query.plans.findFirst();
    await addCartItem(handle.db, cart.cartId, plan!.id, 1);
    vi.stubGlobal("fetch", priceFetch({ kraken: "50000" }));
    await expect(
      createCheckout(handle.db, { cartToken: cart.token, idempotencyKey: "no-price-order", paymentMethod: "crypto", cryptoAsset: "btc" }),
    ).rejects.toThrow(/BTC price is not available/);
    expect((await handle.db.select().from(orders)).length).toBe(before);
  });

  it("does not switch an order to another coin once a payment request exists", async () => {
    const { payment } = await place("usdt", "switch-coin-order");
    expect(payment.chainId).toBe(56);
    await expect(place("eth", "switch-coin-order")).rejects.toThrow(/already waiting for USDT/);
  });

  it("goes from detected to paid for Ethereum, and only with the exact amount", async () => {
    const { payment } = await place("eth");
    const chain = new FakeChain();
    const hash = `0x${hashFor(payment.id)}`;
    const at = new Date(payment.createdAt.getTime() + MIN);
    const now = new Date(at.getTime() + MIN);
    chain.transfers = [transfer(hash, payment.amountRaw, at, { to: payment.receivingAddress })];
    chain.answers.set(hash, { outcome: "confirming", txHash: hash, blockNumber: 5, confirmations: 3, blockTime: at, fromAddress: "x" });
    expect(await verifyCryptoPayment(handle.db, payment.id, { native: chain, now })).toMatchObject({ status: "confirming" });
    expect((await orderOf(payment.orderId)).paymentStatus).toBe("pending");
    chain.answers.set(hash, verified(hash, payment.amountRaw, at));
    expect(await verifyCryptoPayment(handle.db, payment.id, { native: chain, now })).toMatchObject({ status: "paid" });
    expect((await orderOf(payment.orderId)).paymentStatus).toBe("paid");
  });

  it("holds a wrong amount, naming the coin and the missing part", async () => {
    const { payment } = await place("btc");
    const chain = new FakeChain();
    const at = new Date(payment.createdAt.getTime() + MIN);
    // 5% too little: close to this order, far from the other test orders' exact amounts.
    const short = (BigInt(payment.amountRaw) * 95n) / 100n;
    await handle.db.update(cryptoPayments).set({ amountReleasedAt: at }).where(eq(cryptoPayments.chainId, 0));
    await handle.db.update(cryptoPayments).set({ amountReleasedAt: null }).where(eq(cryptoPayments.id, payment.id));
    chain.transfers = [transfer(hashFor(payment.id), short.toString(), at, { to: payment.receivingAddress })];
    const result = await verifyCryptoPayment(handle.db, payment.id, { native: chain, now: new Date(at.getTime() + MIN) });
    expect(result.status).toBe("manual_review");
    const row = await getCryptoPaymentByOrderId(handle.db, payment.orderId);
    expect(row!.lastError).toMatch(/^Underpaid: received 0\.\d+ BTC, expected 0\.\d+ BTC/);
    expect((await orderOf(payment.orderId)).paymentStatus).toBe("pending");
  });

  it("accepts a Bitcoin payment seen in time even when its block comes hours later", async () => {
    const { payment } = await place("btc");
    const chain = new FakeChain();
    const hash = hashFor(payment.id);
    const seen = new Date(payment.createdAt.getTime() + 5 * MIN);
    chain.transfers = [transfer(hash, payment.amountRaw, seen, { to: payment.receivingAddress })];
    chain.answers.set(hash, { outcome: "confirming", txHash: hash, blockNumber: 0, confirmations: 0, blockTime: seen, fromAddress: "x" });
    await verifyCryptoPayment(handle.db, payment.id, { native: chain, now: seen });
    const mined = new Date(payment.expiresAt.getTime() + 180 * MIN);
    chain.answers.set(hash, verified(hash, payment.amountRaw, mined));
    expect(await verifyCryptoPayment(handle.db, payment.id, { native: chain, now: mined })).toMatchObject({ status: "paid" });
  });

  it("holds a payment that was really sent too late", async () => {
    const { payment } = await place("btc");
    const chain = new FakeChain();
    const hash = hashFor(payment.id);
    const late = new Date(payment.expiresAt.getTime() + 90 * MIN);
    chain.transfers = [transfer(hash, payment.amountRaw, late, { to: payment.receivingAddress })];
    chain.answers.set(hash, verified(hash, payment.amountRaw, late));
    expect(await verifyCryptoPayment(handle.db, payment.id, { native: chain, now: late })).toMatchObject({ status: "late_payment" });
    expect((await orderOf(payment.orderId)).paymentStatus).toBe("pending");
  });

  it("follows a replaced Bitcoin transaction to its new ID", async () => {
    const { payment } = await place("btc");
    const chain = new FakeChain();
    const [first, second] = [hashFor(`${payment.id}-1`), hashFor(`${payment.id}-2`)];
    const now = new Date(payment.createdAt.getTime() + 5 * MIN);
    chain.transfers = [transfer(first, payment.amountRaw, now, { to: payment.receivingAddress })];
    chain.answers.set(first, { outcome: "confirming", txHash: first, blockNumber: 0, confirmations: 0, blockTime: now, fromAddress: "x" });
    await verifyCryptoPayment(handle.db, payment.id, { native: chain, now });
    chain.answers.delete(first);
    chain.transfers = [transfer(second, payment.amountRaw, now, { to: payment.receivingAddress })];
    chain.answers.set(second, verified(second, payment.amountRaw, now));
    expect(await verifyCryptoPayment(handle.db, payment.id, { native: chain, now })).toMatchObject({ status: "pending", txHash: null });
    expect(await verifyCryptoPayment(handle.db, payment.id, { native: chain, now })).toMatchObject({ status: "paid", txHash: second });
  });

  it("asks a person to check Ether that came through a contract", async () => {
    const { payment } = await place("eth");
    const chain = new FakeChain();
    const now = new Date(payment.createdAt.getTime() + MIN);
    chain.transfers = [transfer("contract transfer in block 5", payment.amountRaw, now, { to: payment.receivingAddress, viaContract: true })];
    expect(await verifyCryptoPayment(handle.db, payment.id, { native: chain, now })).toMatchObject({ status: "manual_review" });
  });

  it("does not expire an order while an Ethereum scan is only partly done", async () => {
    const { payment } = await place("eth");
    const now = new Date(payment.expiresAt.getTime() + MIN);
    const partial = new FakeChain();
    partial.findTokenTransfers = async () => ({ transfers: [], pagesScanned: 1, truncated: true, scannedToBlock: 7 });
    expect((await verifyCryptoPayment(handle.db, payment.id, { native: partial, now })).status).toBe("pending");
    expect((await verifyCryptoPayment(handle.db, payment.id, { native: new FakeChain(), now })).status).toBe("expired");
  });

  it("does not pay twice with one transaction, and a source outage changes nothing", async () => {
    const [a, b] = [await place("eth"), await place("eth")];
    const chain = new FakeChain();
    const hash = `0x${hashFor(a.payment.id)}`;
    const now = new Date(b.payment.createdAt.getTime() + MIN);
    chain.answers.set(hash, new Error("node down"));
    expect((await verifyCryptoPayment(handle.db, a.payment.id, { native: chain, now, submittedTxHash: hash })).status).toBe("verification_error");
    chain.answers.set(hash, verified(hash, a.payment.amountRaw, now));
    expect((await verifyCryptoPayment(handle.db, a.payment.id, { native: chain, now, submittedTxHash: hash })).status).toBe("paid");
    expect((await verifyCryptoPayment(handle.db, b.payment.id, { native: chain, now, submittedTxHash: hash })).status).toBe("manual_review");
  });

  it("is also checked by the background job after the customer leaves", async () => {
    const { payment } = await place("eth");
    const chain = new FakeChain();
    const hash = `0x${hashFor(payment.id)}`;
    const now = new Date(payment.createdAt.getTime() + MIN);
    chain.transfers = [transfer(hash, payment.amountRaw, now, { to: payment.receivingAddress })];
    chain.answers.set(hash, verified(hash, payment.amountRaw, now));
    const quiet = { name: "quiet", findTokenTransfers: async () => ({ transfers: [], pagesScanned: 1, truncated: false }) };
    const sweep = await monitorCryptoPayments(handle.db, { native: chain, explorer: quiet, now });
    expect(sweep.paid).toBe(1);
    expect((await orderOf(payment.orderId)).paymentStatus).toBe("paid");
  });
});

describe("texts", () => {
  it("has every new checkout text in all languages, with the same placeholders", () => {
    const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();
    const en = dictionaries.en as Record<string, string>;
    const keys = Object.keys(en).filter((key) => key.startsWith("checkout.coin") || key === "checkout.continueWithCoin");
    expect(keys.length).toBeGreaterThanOrEqual(14);
    for (const [locale, words] of Object.entries(dictionaries) as [string, Record<string, string>][]) {
      for (const key of keys) {
        expect(words[key], `${locale} ${key}`).toBeTruthy();
        expect(holes(words[key]!), `${locale} ${key}`).toBe(holes(en[key]!));
      }
    }
  });

  it("explains Bitcoin and Ethereum in the payment terms of every language", () => {
    for (const locale of ["en", "fr", "es", "ar"] as const) {
      const doc = legalDoc(locale, "payments", { contactEmail: "contact@esimprove.com" } as never);
      const section = doc.sections.find((entry) => entry.id === "bitcoin-ethereum");
      expect(JSON.stringify(section), locale).toMatch(/Bitcoin[\s\S]*Ethereum/);
      expect(JSON.stringify(section), locale).toContain("12");
    }
  });
});
