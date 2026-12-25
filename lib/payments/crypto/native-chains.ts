import { sameAddress } from "@/lib/payments/crypto/amount";
import { NATIVE_TOKEN, type NativeAssetKey } from "@/lib/payments/crypto/assets";
import type { TransferVerification } from "@/lib/payments/crypto/bnb-verifier";
import type {
  ExplorerProvider,
  ExplorerScanResult,
  TokenTransfer,
  TokenTransferQuery,
} from "@/lib/payments/crypto/explorer-provider";

/**
 * Bitcoin and Ethereum: find incoming payments and verify them. Read-only
 * public data; nothing here can move funds and no key is needed.
 */
export interface NativeChain extends ExplorerProvider {
  verify(
    txHash: string,
    expected: { amountRaw: bigint; requiredConfirmations: number; now: Date },
  ): Promise<TransferVerification>;
}

const TIMEOUT_MS = 8_000;

function safeInt(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) throw new Error("Invalid number from blockchain API");
  return n;
}

// ---------------------------------------------------------------------------
// Bitcoin (Esplora API: mempool.space, then blockstream.info)
// ---------------------------------------------------------------------------

const ESPLORA_URLS = ["https://mempool.space/api", "https://blockstream.info/api"];
const MAX_BTC_PAGES = 8;

interface EsploraTx {
  txid: string;
  vin: { prevout?: { scriptpubkey_address?: string } | null }[];
  vout: { scriptpubkey_address?: string; value: number }[];
  status: { confirmed: boolean; block_height?: number; block_time?: number };
}

function parseEsploraTx(value: unknown): EsploraTx {
  const tx = value as EsploraTx;
  if (
    !tx ||
    typeof tx.txid !== "string" ||
    !/^[0-9a-f]{64}$/.test(tx.txid) ||
    !Array.isArray(tx.vin) ||
    !Array.isArray(tx.vout) ||
    typeof tx.status?.confirmed !== "boolean"
  ) {
    throw new Error("Invalid Bitcoin transaction data");
  }
  return tx;
}

export class BitcoinChain implements NativeChain {
  readonly name = "bitcoin-esplora";

  constructor(
    private readonly wallet: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly urls: string[] = ESPLORA_URLS,
  ) {}

  /** null means "not found" (HTTP 404); every other failure throws. */
  private async get(base: string, path: string): Promise<unknown> {
    const response = await this.fetchImpl(`${base}${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Bitcoin API returned HTTP ${response.status}`);
    return response.json();
  }

  private async first<T>(run: (base: string) => Promise<T>): Promise<T> {
    let lastError: unknown;
    for (const base of this.urls) {
      try {
        return await run(base);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }

  async findTokenTransfers(query: TokenTransferQuery): Promise<ExplorerScanResult> {
    return this.first(async (base) => {
      const transfers: TokenTransfer[] = [];
      let path = `/address/${this.wallet}/txs`;
      for (let page = 1; page <= MAX_BTC_PAGES; page += 1) {
        const body = await this.get(base, path);
        if (!Array.isArray(body)) throw new Error("Invalid Bitcoin address data");
        const txs = body.map(parseEsploraTx);
        let reachedSince = false;
        for (const tx of txs) {
          const time = tx.status.confirmed
            ? new Date(safeInt(tx.status.block_time) * 1000)
            : (query.until ?? new Date());
          // Block clocks may run up to two hours behind.
          if (time.getTime() < query.since.getTime() - BTC_CLOCK_TOLERANCE_MS) {
            reachedSince = true;
            continue;
          }
          for (const out of tx.vout) {
            if (out.scriptpubkey_address !== this.wallet) continue;
            transfers.push({
              hash: tx.txid,
              from: tx.vin[0]?.prevout?.scriptpubkey_address ?? "",
              to: this.wallet,
              contractAddress: NATIVE_TOKEN,
              valueRaw: safeInt(out.value).toString(),
              blockNumber: tx.status.block_height ?? 0,
              timestamp: time,
            });
          }
        }
        const lastConfirmed = txs.filter((tx) => tx.status.confirmed).at(-1);
        if (reachedSince || !lastConfirmed) return { transfers, pagesScanned: page, truncated: false };
        path = `/address/${this.wallet}/txs/chain/${lastConfirmed.txid}`;
      }
      return { transfers, pagesScanned: MAX_BTC_PAGES, truncated: true };
    });
  }

  async verify(
    txHash: string,
    expected: { amountRaw: bigint; requiredConfirmations: number; now: Date },
  ): Promise<TransferVerification> {
    // "Not found" only when every source says so: one source may lag behind.
    let found: { base: string; tx: EsploraTx } | null = null;
    let failure: unknown = null;
    for (const base of this.urls) {
      try {
        const body = await this.get(base, `/tx/${txHash.toLowerCase()}`);
        if (body === null) continue;
        found = { base, tx: parseEsploraTx(body) };
        break;
      } catch (error) {
        failure = error;
      }
    }
    if (!found) {
      if (failure) throw failure;
      return { outcome: "rejected", reason: "transaction_not_found" };
    }

    const { base, tx } = found;
    if (tx.txid !== txHash.toLowerCase()) throw new Error("Bitcoin API returned another transaction");
    const matches = tx.vout.filter(
      (out) => out.scriptpubkey_address === this.wallet && BigInt(safeInt(out.value)) === expected.amountRaw,
    );
    if (matches.length === 0) return { outcome: "rejected", reason: "no_matching_transfer" };
    if (matches.length > 1) return { outcome: "rejected", reason: "ambiguous_transfer" };

    const fromAddress = tx.vin[0]?.prevout?.scriptpubkey_address ?? "";
    if (!tx.status.confirmed) {
      return {
        outcome: "confirming",
        txHash: tx.txid,
        blockNumber: 0,
        confirmations: 0,
        blockTime: expected.now,
        fromAddress,
      };
    }
    const blockNumber = safeInt(tx.status.block_height);
    const blockTime = new Date(safeInt(tx.status.block_time) * 1000);
    const tip = safeInt(await this.get(base, "/blocks/tip/height"));
    const confirmations = Math.max(1, tip - blockNumber + 1);
    if (confirmations < expected.requiredConfirmations) {
      return { outcome: "confirming", txHash: tx.txid, blockNumber, confirmations, blockTime, fromAddress };
    }
    return {
      outcome: "verified",
      settlement: {
        txHash: tx.txid,
        fromAddress,
        toAddress: this.wallet,
        valueRaw: expected.amountRaw.toString(),
        blockNumber,
        confirmations,
        blockTime,
      },
    };
  }
}

export const BTC_CLOCK_TOLERANCE_MS = 2 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Ethereum (public JSON-RPC nodes)
// ---------------------------------------------------------------------------

/** ETH_RPC_URL (optional) is tried first when the owner adds a private node. */
const ETH_RPC_URLS = [
  "https://eth.drpc.org",
  "https://cloudflare-eth.com",
  "https://ethereum-rpc.publicnode.com",
];
/** Newest blocks are skipped: other nodes may not have them yet. */
const ETH_HEAD_LAG = 2;
/** One scan stops here and continues from its last block on the next check. */
const ETH_SCAN_BUDGET_MS = 5_000;

interface EthTx {
  hash: string;
  from: string;
  to: string | null;
  value: string;
  blockNumber: string | null;
}

interface AccountState {
  balance: bigint;
  nonce: number;
}

export class EthereumChain implements NativeChain {
  readonly name = "ethereum-rpc";
  private readonly urls: string[];

  constructor(
    private readonly wallet: string,
    private readonly fetchImpl: typeof fetch = fetch,
    urls?: string[],
  ) {
    const own = process.env.ETH_RPC_URL?.trim();
    this.urls = urls ?? [...(own?.startsWith("https://") ? [own] : []), ...ETH_RPC_URLS];
  }

  private async rpc(url: string, method: string, params: unknown[]): Promise<unknown> {
    const response = await this.fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Ethereum node returned HTTP ${response.status}`);
    const body = (await response.json()) as { result?: unknown; error?: unknown };
    if (body.error || body.result === undefined) throw new Error(`Ethereum node refused ${method}`);
    return body.result;
  }

  private async state(url: string, block: number): Promise<AccountState> {
    const tag = `0x${block.toString(16)}`;
    const [balance, nonce] = await Promise.all([
      this.rpc(url, "eth_getBalance", [this.wallet, tag]),
      this.rpc(url, "eth_getTransactionCount", [this.wallet, tag]),
    ]);
    if (typeof balance !== "string") throw new Error("Invalid Ethereum balance");
    return { balance: BigInt(balance), nonce: safeInt(nonce) };
  }

  /**
   * Ether transfers leave no log to search for. Instead the wallet's balance
   * is compared between two blocks, and the range is cut in four until the exact
   * block of each change is found; only those blocks are downloaded.
   */
  async findTokenTransfers(query: TokenTransferQuery): Promise<ExplorerScanResult> {
    let lastError: unknown;
    for (const url of this.urls) {
      try {
        return await this.scan(url, query);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }

  private async scan(url: string, query: TokenTransferQuery): Promise<ExplorerScanResult> {
    if (safeInt(await this.rpc(url, "eth_chainId", [])) !== 1) throw new Error("Node is not Ethereum mainnet");
    const latest = safeInt(await this.rpc(url, "eth_blockNumber", []));
    const head = latest - ETH_HEAD_LAG;
    const now = (query.until ?? new Date()).getTime();
    // One block every 12 seconds at most, so this never starts too late.
    const estimated = head - Math.ceil(Math.max(0, now - query.since.getTime()) / 12_000) - 10;
    const start = Math.max(1, query.fromBlock ?? estimated);
    if (start >= head) return { transfers: [], pagesScanned: 0, truncated: false };

    const deadline = Date.now() + ETH_SCAN_BUDGET_MS;
    const transfers: TokenTransfer[] = [];
    let scannedTo = start;

    const search = async (low: number, high: number, from: AccountState, to: AccountState): Promise<boolean> => {
      if (from.balance === to.balance && from.nonce === to.nonce) {
        scannedTo = high;
        return true;
      }
      if (Date.now() > deadline) return false;
      if (high - low === 1) {
        transfers.push(...(await this.blockTransfers(url, high, from, to)));
        scannedTo = high;
        return true;
      }
      const middles = [1, 2, 3]
        .map((part) => low + Math.floor(((high - low) * part) / 4))
        .filter((block, i, all) => block > low && block !== all[i - 1]);
      const states = await Promise.all(middles.map((block) => this.state(url, block)));
      const blocks = [low, ...middles, high];
      const points = [from, ...states, to];
      // Oldest part first, so scannedTo never passes an unread block.
      for (let i = 1; i < blocks.length; i += 1) {
        if (!(await search(blocks[i - 1]!, blocks[i]!, points[i - 1]!, points[i]!))) return false;
      }
      return true;
    };

    const [before, after] = await Promise.all([this.state(url, start), this.state(url, head)]);
    const complete = await search(start, head, before, after);
    return { transfers, pagesScanned: 1, truncated: !complete, scannedToBlock: scannedTo };
  }

  private async blockTransfers(
    url: string,
    number: number,
    before: AccountState,
    after: AccountState,
  ): Promise<TokenTransfer[]> {
    const block = (await this.rpc(url, "eth_getBlockByNumber", [`0x${number.toString(16)}`, true])) as {
      timestamp?: unknown;
      transactions?: EthTx[];
    } | null;
    if (!block || !Array.isArray(block.transactions)) throw new Error("Invalid Ethereum block");
    const base = {
      to: this.wallet,
      contractAddress: NATIVE_TOKEN,
      blockNumber: number,
      timestamp: new Date(safeInt(block.timestamp) * 1000),
    };
    const direct = block.transactions
      .filter((tx) => sameAddress(tx.to, this.wallet) && BigInt(tx.value) > 0n)
      .map((tx) => ({ ...base, hash: tx.hash, from: tx.from, valueRaw: BigInt(tx.value).toString() }));

    // Money can also arrive from inside a smart contract (some exchanges and
    // smart wallets). It has no direct transaction, so a person must check it.
    const hidden =
      before.nonce === after.nonce
        ? after.balance - before.balance - direct.reduce((sum, tx) => sum + BigInt(tx.valueRaw), 0n)
        : 0n;
    return hidden > 0n
      ? [
          ...direct,
          {
            ...base,
            hash: `contract transfer in block ${number}`,
            from: "",
            valueRaw: hidden.toString(),
            viaContract: true,
          },
        ]
      : direct;
  }

  async verify(
    txHash: string,
    expected: { amountRaw: bigint; requiredConfirmations: number; now: Date },
  ): Promise<TransferVerification> {
    let pending: TransferVerification | null = null;
    let failure: unknown = null;
    for (const url of this.urls) {
      try {
        const answer = await this.verifyWith(url, txHash, expected);
        const missing =
          answer.outcome === "rejected" &&
          (answer.reason === "transaction_not_found" || answer.reason === "receipt_pending");
        if (!missing) return answer;
        pending = answer;
      } catch (error) {
        failure = error;
      }
    }
    if (pending) return pending;
    throw failure;
  }

  private async verifyWith(
    url: string,
    txHash: string,
    expected: { amountRaw: bigint; requiredConfirmations: number },
  ): Promise<TransferVerification> {
    if (safeInt(await this.rpc(url, "eth_chainId", [])) !== 1) return { outcome: "rejected", reason: "wrong_network" };
    const tx = (await this.rpc(url, "eth_getTransactionByHash", [txHash])) as EthTx | null;
    if (!tx || !sameAddress(tx.hash, txHash)) return { outcome: "rejected", reason: "transaction_not_found" };
    const receipt = (await this.rpc(url, "eth_getTransactionReceipt", [txHash])) as {
      status?: unknown;
      blockNumber?: unknown;
    } | null;
    if (!receipt) return { outcome: "rejected", reason: "receipt_pending" };
    if (receipt.status !== "0x1") return { outcome: "rejected", reason: "failed_receipt" };
    if (!sameAddress(tx.to, this.wallet) || BigInt(tx.value) !== expected.amountRaw) {
      return { outcome: "rejected", reason: "no_matching_transfer" };
    }

    const blockNumber = safeInt(receipt.blockNumber);
    const [block, latest] = await Promise.all([
      this.rpc(url, "eth_getBlockByNumber", [`0x${blockNumber.toString(16)}`, false]) as Promise<{
        timestamp?: unknown;
      } | null>,
      this.rpc(url, "eth_blockNumber", []),
    ]);
    if (!block) return { outcome: "rejected", reason: "receipt_pending" };
    const blockTime = new Date(safeInt(block.timestamp) * 1000);
    const confirmations = Math.max(0, safeInt(latest) - blockNumber + 1);
    if (confirmations < expected.requiredConfirmations) {
      return { outcome: "confirming", txHash: tx.hash, blockNumber, confirmations, blockTime, fromAddress: tx.from };
    }
    return {
      outcome: "verified",
      settlement: {
        txHash: tx.hash,
        fromAddress: tx.from,
        toAddress: this.wallet,
        valueRaw: expected.amountRaw.toString(),
        blockNumber,
        confirmations,
        blockTime,
      },
    };
  }
}

export function nativeChain(key: NativeAssetKey, wallet: string): NativeChain {
  return key === "btc" ? new BitcoinChain(wallet) : new EthereumChain(wallet);
}
