/**
 * The coins checkout accepts. Public facts only (no secrets, no server code),
 * so the checkout form, the payment page, the order page and admin share one
 * list. USDT keeps its reviewed configuration in config.ts.
 *
 * The receiving addresses are the owner's public addresses. A private key or
 * recovery phrase must never appear anywhere in this project.
 */
export const CRYPTO_ASSET_KEYS = ["usdt", "btc", "eth"] as const;
export type CryptoAssetKey = (typeof CRYPTO_ASSET_KEYS)[number];
export type NativeAssetKey = Exclude<CryptoAssetKey, "usdt">;

/** Stored in crypto_payments.token_contract for coins that have no contract. */
export const NATIVE_TOKEN = "native";

export interface CryptoAssetInfo {
  key: CryptoAssetKey;
  symbol: string;
  name: string;
  /** Stored in crypto_payments.payment_asset. */
  asset: string;
  network: string;
  standard: string;
  /** crypto_payments.chain_id. Bitcoin has no chain ID, so it is stored as 0. */
  chainId: number;
  decimals: number;
  txBaseUrl: string;
}

export const CRYPTO_ASSETS: Record<CryptoAssetKey, CryptoAssetInfo> = {
  usdt: {
    key: "usdt",
    symbol: "USDT",
    name: "USDT",
    asset: "Binance-Peg USDT (BEP-20)",
    network: "BNB Smart Chain",
    standard: "BEP-20",
    chainId: 56,
    decimals: 18,
    txBaseUrl: "https://bscscan.com/tx/",
  },
  btc: {
    key: "btc",
    symbol: "BTC",
    name: "Bitcoin",
    asset: "Bitcoin (BTC)",
    network: "Bitcoin",
    standard: "BTC",
    chainId: 0,
    decimals: 8,
    txBaseUrl: "https://mempool.space/tx/",
  },
  eth: {
    key: "eth",
    symbol: "ETH",
    name: "Ethereum",
    asset: "Ether (ETH)",
    network: "Ethereum",
    standard: "ETH",
    chainId: 1,
    decimals: 18,
    txBaseUrl: "https://etherscan.io/tx/",
  },
};

export const NATIVE_WALLETS: Record<NativeAssetKey, string> = {
  btc: "bc1qql7xvwgne37xk4wfwgk2pgkw8s9fkl6wdahgtv",
  eth: "0xBF93e7123FfEf0973d469F6Ce39D201dC2e5Aa5E",
};

/** Blocks needed before an order is paid. */
export const NATIVE_CONFIRMATIONS: Record<NativeAssetKey, number> = { btc: 1, eth: 12 };

export function isCryptoAssetKey(value: unknown): value is CryptoAssetKey {
  return CRYPTO_ASSET_KEYS.includes(value as CryptoAssetKey);
}

/** The coin of a stored payment row. */
export function cryptoAssetByChain(chainId: number): CryptoAssetInfo {
  return Object.values(CRYPTO_ASSETS).find((asset) => asset.chainId === chainId) ?? CRYPTO_ASSETS.usdt;
}

/** Transaction IDs: 64 hex characters, with 0x on Ethereum and BNB Smart Chain only. */
export function isCryptoTxHash(key: CryptoAssetKey, value: string): boolean {
  return key === "btc" ? /^[0-9a-fA-F]{64}$/.test(value) : /^0x[0-9a-fA-F]{64}$/.test(value);
}
