import type { CryptoAssetKey } from "@/lib/payments/crypto/assets";

/** Bitcoin, Ethereum and USDT marks (decorative; the coin name is always next to them). */
export function CoinIcon({ coin }: { coin: CryptoAssetKey }) {
  if (coin === "btc") {
    return (
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="13" fill="#f7931a" />
        <path
          transform="rotate(12 14 14)"
          fill="none"
          stroke="#fff"
          strokeWidth="2.1"
          strokeLinejoin="round"
          d="M10.5 8.5v11M9 8.5h6a2.7 2.7 0 0 1 0 5.4h-4.5M10.5 13.9h5.3a2.8 2.8 0 0 1 0 5.6H9M12.3 8.5V6M15 8.5V6M12.3 22v-2.5M15 22v-2.5"
        />
      </svg>
    );
  }
  if (coin === "eth") {
    return (
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <path fill="#8a92b2" d="M14 1v9.5l8 3.6z" />
        <path fill="#62688f" d="M14 1L6 14.1l8-3.6z" />
        <path fill="#62688f" d="M14 10.5v8.3l8-4.7z" />
        <path fill="#454a75" d="M14 10.5l-8 3.6 8 4.7z" />
        <path fill="#8a92b2" d="M14 20.4V27l8-11.3z" />
        <path fill="#62688f" d="M14 27v-6.6l-8-4.7z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="13" fill="#26a17b" />
      <path
        fill="#fff"
        d="M15.7 12.6v-2h4.6V7.5H7.7v3.1h4.6v2c-3.7.2-6.5.9-6.5 1.8s2.8 1.6 6.5 1.8v6h3.4v-6c3.7-.2 6.5-.9 6.5-1.8s-2.8-1.6-6.5-1.8zm0 2.9c-.4 0-2.9.1-3.4 0-3.3-.1-5.7-.6-5.7-1.2s2.4-1.1 5.7-1.2v2.1h3.4v-2.1c3.2.1 5.6.6 5.6 1.2s-2.4 1.1-5.6 1.2z"
      />
    </svg>
  );
}
