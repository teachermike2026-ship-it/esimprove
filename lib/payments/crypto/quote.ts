import { randomInt } from "node:crypto";
import { CRYPTO_ASSETS, type NativeAssetKey } from "@/lib/payments/crypto/assets";
import { CryptoAmountError, formatRawTokenAmount } from "@/lib/payments/crypto/amount";

/**
 * Bitcoin and Ethereum amounts. Unlike USDT their price moves, so the server
 * asks three public exchanges for the current price. At least two must answer
 * and agree within 2%; otherwise no payment is offered. The browser never
 * supplies a price.
 */

const PAIRS: Record<NativeAssetKey, { coinbase: string; kraken: string; bitstamp: string }> = {
  btc: { coinbase: "BTC-USD", kraken: "XBTUSD", bitstamp: "btcusd" },
  eth: { coinbase: "ETH-USD", kraken: "ETHUSD", bitstamp: "ethusd" },
};
const MAX_SPREAD = 0.02;

export class CryptoRateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CryptoRateError";
  }
}

function price(value: unknown): number {
  const n = typeof value === "string" || typeof value === "number" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n <= 0) throw new CryptoRateError("Invalid price");
  return n;
}

async function getJson(url: string, fetchImpl: typeof fetch): Promise<Record<string, unknown>> {
  const response = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new CryptoRateError(`HTTP ${response.status}`);
  return (await response.json()) as Record<string, unknown>;
}

/** Current price of one coin in US cents. */
export async function fetchUsdRateCents(
  key: NativeAssetKey,
  fetchImpl: typeof fetch = fetch,
): Promise<bigint> {
  const pair = PAIRS[key];
  const answers = await Promise.allSettled([
    getJson(`https://api.coinbase.com/v2/prices/${pair.coinbase}/spot`, fetchImpl).then((body) =>
      price((body.data as { amount?: unknown } | undefined)?.amount),
    ),
    getJson(`https://api.kraken.com/0/public/Ticker?pair=${pair.kraken}`, fetchImpl).then((body) => {
      const ticker = Object.values((body.result ?? {}) as Record<string, { c?: unknown[] }>)[0];
      return price(ticker?.c?.[0]);
    }),
    getJson(`https://www.bitstamp.net/api/v2/ticker/${pair.bitstamp}/`, fetchImpl).then((body) => price(body.last)),
  ]);
  const prices = answers
    .flatMap((answer) => (answer.status === "fulfilled" ? [answer.value] : []))
    .sort((a, b) => a - b);

  // The closest two prices: one broken exchange cannot move the result.
  let best: [number, number] | null = null;
  for (let i = 1; i < prices.length; i += 1) {
    const [low, high] = [prices[i - 1]!, prices[i]!];
    if (!best || high / low < best[1] / best[0]) best = [low, high];
  }
  if (!best || best[1] / best[0] - 1 > MAX_SPREAD) {
    throw new CryptoRateError("No agreed market price is available");
  }
  return BigInt(Math.round(((best[0] + best[1]) / 2) * 100));
}

export interface NativeAmount {
  amountRaw: bigint;
  amountRawString: string;
  /** Decimal amount shown to the customer (stored in crypto_payments.amount_usdt). */
  amountUsdt: string;
  suffix: number;
}

/**
 * Convert a USD total to satoshi or wei, rounded up, plus a random identifier
 * in the last visible digits (up to 50 satoshi, or 99 units in the 8th decimal
 * of ETH) so that every open order has its own amount.
 */
export function generateNativeAmount(
  key: NativeAssetKey,
  amountMinor: number,
  currency: string,
  rateCents: bigint,
  random: (max: number) => number = (max) => randomInt(1, max + 1),
): NativeAmount {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new CryptoAmountError("Order total must be a positive integer amount in minor units");
  }
  if (currency.trim().toUpperCase() !== "USD") {
    throw new CryptoAmountError("Crypto checkout supports USD-priced orders only");
  }
  if (rateCents <= 0n) throw new CryptoAmountError("Invalid market price");

  const { decimals } = CRYPTO_ASSETS[key];
  // Smallest priced step: 1 satoshi, or 0.000001 ETH.
  const step = key === "btc" ? 1n : 10n ** 12n;
  const suffixStep = key === "btc" ? 1n : 10n ** 10n;
  const divisor = rateCents * step;
  const units = (BigInt(amountMinor) * 10n ** BigInt(decimals) + divisor - 1n) / divisor;
  const base = units * step;
  if (key === "btc" && base < 546n) {
    throw new CryptoAmountError("The order total is below the smallest Bitcoin payment");
  }
  const suffix = random(key === "btc" ? 50 : 99);
  const amountRaw = base + BigInt(suffix) * suffixStep;
  return {
    amountRaw,
    amountRawString: amountRaw.toString(),
    amountUsdt: formatRawTokenAmount(amountRaw, decimals),
    suffix,
  };
}
