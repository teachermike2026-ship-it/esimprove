import { CreditCardIcon } from "@/components/icons";
import { getI18n } from "@/lib/i18n/server";

/**
 * The payment methods, as the owner asked for them. The checkout takes USDT
 * today; Bitcoin and Ethereum must work there before this goes live.
 */
export async function PaymentBar() {
  const { t } = await getI18n();
  return (
    <div className="es-shell">
      <div className="es-travel-pay" data-app-purchase-ui="">
        <p>
          {t("home.travel.payLabel")}{" "}
          <bdi>
            Visa · Mastercard · Apple Pay · Google Pay<span data-app-usdt-ui=""> · Crypto (BTC, ETH, USDT)</span>
          </bdi>
        </p>
        <ul aria-hidden="true" dir="ltr">
          <li className="es-pay-visa">VISA</li>
          <li>
            <svg viewBox="0 0 40 26">
              <circle cx="14" cy="13" r="11" fill="#eb001b" />
              <circle cx="26" cy="13" r="11" fill="#f79e1b" />
              <path d="M20 3.8a11 11 0 0 1 0 18.4 11 11 0 0 1 0-18.4z" fill="#ff5f00" />
            </svg>
          </li>
          <li className="es-pay-word">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M12.15 6.9c-.95 0-2.42-1.08-3.96-1.04-2.04.03-3.91 1.18-4.96 3.01-2.12 3.68-.55 9.1 1.52 12.09 1.01 1.45 2.21 3.09 3.79 3.04 1.52-.07 2.09-.99 3.94-.99 1.83 0 2.35.99 3.96.95 1.64-.03 2.68-1.48 3.68-2.95 1.16-1.69 1.64-3.33 1.66-3.42-.04-.01-3.18-1.22-3.22-4.86-.03-3.04 2.48-4.49 2.6-4.56-1.43-2.09-3.62-2.32-4.39-2.38-2-.16-3.68 1.09-4.61 1.09zM15.53 3.83c.84-1.01 1.4-2.43 1.25-3.83-1.21.05-2.66.8-3.53 1.82-.78.9-1.45 2.34-1.27 3.71 1.34.1 2.71-.69 3.56-1.7" />
            </svg>
            Pay
          </li>
          <li className="es-pay-word">
            <svg viewBox="0 0 24 24">
              <path fill="#4285f4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-2 3.3-4.8 3.3-8.2z" />
              <path fill="#34a853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8a6.7 6.7 0 0 1-10-3.5H2.1v2.9A11 11 0 0 0 12 23z" />
              <path fill="#fbbc05" d="M5.7 14a6.6 6.6 0 0 1 0-4.2V7H2.1a11 11 0 0 0 0 9.9L5.7 14z" />
              <path fill="#ea4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.6 2.9A6.6 6.6 0 0 1 12 5.4z" />
            </svg>
            Pay
          </li>
          <li data-app-usdt-ui="">
            <svg viewBox="0 0 28 28">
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
          </li>
          <li data-app-usdt-ui="">
            <svg viewBox="0 0 28 28">
              <path fill="#8a92b2" d="M14 1v9.5l8 3.6z" />
              <path fill="#62688f" d="M14 1L6 14.1l8-3.6z" />
              <path fill="#62688f" d="M14 10.5v8.3l8-4.7z" />
              <path fill="#454a75" d="M14 10.5l-8 3.6 8 4.7z" />
              <path fill="#8a92b2" d="M14 20.4V27l8-11.3z" />
              <path fill="#62688f" d="M14 27v-6.6l-8-4.7z" />
            </svg>
          </li>
          <li data-app-usdt-ui="">
            <svg viewBox="0 0 28 28">
              <circle cx="14" cy="14" r="13" fill="#26a17b" />
              <path
                fill="#fff"
                d="M15.7 12.6v-2h4.6V7.5H7.7v3.1h4.6v2c-3.7.2-6.5.9-6.5 1.8s2.8 1.6 6.5 1.8v6h3.4v-6c3.7-.2 6.5-.9 6.5-1.8s-2.8-1.6-6.5-1.8zm0 2.9c-.4 0-2.9.1-3.4 0-3.3-.1-5.7-.6-5.7-1.2s2.4-1.1 5.7-1.2v2.1h3.4v-2.1c3.2.1 5.6.6 5.6 1.2s-2.4 1.1-5.6 1.2z"
              />
            </svg>
          </li>
          <li>
            <CreditCardIcon />
          </li>
        </ul>
      </div>
    </div>
  );
}
