"use client";

import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { isAndroidAppSession } from "@/components/android-app-context";
import { PLAY_BILLING_ATTRIBUTE, PLAY_CHECKOUT_RELOAD_KEY, shouldReloadForPlayCheckout } from "@/lib/android-app";

/** Payment method identifier of Google Play Billing for the Digital Goods and Payment Request APIs. */
export const PLAY_BILLING_METHOD = "https://play.google.com/billing";

interface ItemDetails {
  itemId: string;
  price: { currency: string; value: string };
}
interface PurchaseDetails {
  itemId: string;
  purchaseToken: string;
}
interface DigitalGoodsService {
  getDetails(itemIds: string[]): Promise<ItemDetails[]>;
  listPurchases(): Promise<PurchaseDetails[]>;
}
type DigitalGoodsWindow = Window & {
  getDigitalGoodsService?: (serviceProvider: string) => Promise<DigitalGoodsService>;
};

type View = "hidden" | "loading" | "ready" | "working" | "unavailable" | "pending" | "cancelled" | "review" | "error";

interface VerifyResponse {
  ok: boolean;
  status?: "delivered" | "processing" | "pending" | "cancelled" | "review";
  orderNumber?: string | null;
  accessToken?: string | null;
}

/** Formats Google's price in the visitor's language. Falls back to "value currency". */
export function formatPlayPrice(price: { currency: string; value: string }, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: price.currency }).format(Number(price.value));
  } catch {
    return `${price.value} ${price.currency}`;
  }
}

async function postVerify(productId: string, purchaseToken: string): Promise<VerifyResponse> {
  let last: VerifyResponse = { ok: false };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch("/api/play-billing/verify", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId, purchaseToken }),
      });
      last = (await response.json().catch(() => ({ ok: false }))) as VerifyResponse;
      if (response.status < 500) return last;
    } catch {
      last = { ok: false };
    }
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
  }
  return last;
}

/**
 * Google Play purchase for one plan, inside the Android app only
 * (ANDROID_APP_PURCHASE_MODE = play_billing). In a normal browser, or in the
 * app without the play_billing attribute, it renders nothing. The price shown
 * is Google's (Digital Goods API); the purchase runs through the Payment
 * Request API and is verified on the server before anything is delivered.
 */
export function PlayBillingBuy({ productId }: { productId: string }) {
  const { t, href, locale } = useI18n();
  const [view, setView] = useState<View>("hidden");
  const [price, setPrice] = useState<string | null>(null);

  const finish = useCallback(
    (result: VerifyResponse): boolean => {
      if (result.ok && (result.status === "delivered" || result.status === "processing") && result.orderNumber && result.accessToken) {
        const query = new URLSearchParams({ order: result.orderNumber, token: result.accessToken });
        window.location.assign(href(`/checkout/success?${query.toString()}`));
        return true;
      }
      if (result.ok && result.status === "pending") setView("pending");
      else if (result.ok && result.status === "cancelled") setView("cancelled");
      else if (result.ok && result.status === "review") setView("review");
      else setView("error");
      return false;
    },
    [href],
  );

  useEffect(() => {
    if (!isAndroidAppSession() || document.documentElement.getAttribute(PLAY_BILLING_ATTRIBUTE) !== "play") return;
    const w = window as DigitalGoodsWindow;
    if (typeof w.getDigitalGoodsService !== "function" || typeof window.PaymentRequest !== "function") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setView("unavailable");
      return;
    }
    setView("loading");
    let cancelled = false;
    void (async () => {
      try {
        const service = await w.getDigitalGoodsService!(PLAY_BILLING_METHOD);
        try {
          window.sessionStorage.removeItem(PLAY_CHECKOUT_RELOAD_KEY);
        } catch {
          // Storage unavailable: the reload guard simply stays as it is.
        }
        const [details] = await service.getDetails([productId]);
        if (cancelled) return;
        if (!details) {
          setView("unavailable");
          return;
        }
        setPrice(formatPlayPrice(details.price, locale));
        setView("ready");
      } catch (error) {
        if (cancelled) return;
        // Opened by a client-side navigation from a page with `payment=()`:
        // load this plan page once as a full document, which allows Play.
        let reload = false;
        try {
          reload = shouldReloadForPlayCheckout(error, window.sessionStorage, window.location.pathname);
        } catch {
          // No session storage: never reload, so it cannot loop.
        }
        if (reload) {
          window.location.reload();
          return;
        }
        setView("unavailable");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [productId, locale]);

  async function buy() {
    setView("working");
    let response: PaymentResponse;
    try {
      const request = new PaymentRequest([{ supportedMethods: PLAY_BILLING_METHOD, data: { sku: productId } }], {
        total: { label: "Total", amount: { currency: "USD", value: "0" } },
      });
      response = await request.show();
    } catch {
      // Closed by the customer, or Google Play could not start the purchase.
      setView("cancelled");
      return;
    }
    const token = (response.details as { purchaseToken?: unknown } | null)?.purchaseToken;
    if (typeof token !== "string") {
      await response.complete("fail").catch(() => undefined);
      setView("error");
      return;
    }
    const result = await postVerify(productId, token);
    await response.complete(result.ok && result.status !== "cancelled" ? "success" : "fail").catch(() => undefined);
    finish(result);
  }

  if (view === "hidden") return null;
  return (
    <div className="stack-sm play-billing" style={{ marginTop: "1rem" }} data-play-billing="">
      {price ? (
        <div className="summary-total">
          <span>{t("playBilling.priceLabel")}</span>
          <span dir="ltr">{price}</span>
        </div>
      ) : null}
      {view === "loading" ? <p className="form-note">{t("playBilling.loading")}</p> : null}
      {view === "unavailable" ? <p className="form-note">{t("playBilling.unavailable")}</p> : null}
      {view === "ready" || view === "cancelled" || view === "error" ? (
        <button className="button button-wide" type="button" onClick={() => void buy()}>
          {t("playBilling.buy")}
        </button>
      ) : null}
      {view === "working" ? (
        <p className="form-note" role="status">
          {t("playBilling.working")}
        </p>
      ) : null}
      {view === "pending" ? <p className="form-note" role="status">{t("playBilling.pending")}</p> : null}
      {view === "cancelled" ? <p className="form-note" role="status">{t("playBilling.cancelled")}</p> : null}
      {view === "review" ? <p className="form-note" role="status">{t("playBilling.review")}</p> : null}
      {view === "error" ? <p className="form-note" role="alert">{t("playBilling.error")}</p> : null}
    </div>
  );
}

/**
 * Inside the Android app (play_billing mode only): a plan that has no Google
 * Play product shows this neutral note instead of a price or buy button. No
 * link to, or mention of, the website. Renders nothing in a normal browser.
 */
export function PlayBillingNotInApp() {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(isAndroidAppSession() && document.documentElement.getAttribute(PLAY_BILLING_ATTRIBUTE) === "play");
  }, []);
  if (!show) return null;
  return (
    <p className="form-note" style={{ marginTop: "1rem" }} data-play-billing-not-in-app="">
      {t("appCatalogue.notInApp")}
    </p>
  );
}

/**
 * App-wide recovery, mounted once in the root layout in play_billing mode.
 * Finds purchases Google charged but the server never confirmed (app closed,
 * network lost, crash) and sends them for verification. The server consumes
 * every delivered purchase, so anything Google still lists is unfinished.
 * Normal browsers: renders nothing and calls nothing.
 */
export function PlayBillingRecovery() {
  const { t, href } = useI18n();
  const [found, setFound] = useState<{ status: "ready" | "pending"; link: string | null } | null>(null);

  useEffect(() => {
    if (!isAndroidAppSession() || document.documentElement.getAttribute(PLAY_BILLING_ATTRIBUTE) !== "play") return;
    const w = window as DigitalGoodsWindow;
    if (typeof w.getDigitalGoodsService !== "function") return;
    let cancelled = false;
    void (async () => {
      try {
        const service = await w.getDigitalGoodsService!(PLAY_BILLING_METHOD);
        for (const purchase of await service.listPurchases()) {
          if (cancelled) return;
          const result = await postVerify(purchase.itemId, purchase.purchaseToken);
          if (cancelled) return;
          if (result.ok && (result.status === "delivered" || result.status === "processing") && result.orderNumber && result.accessToken) {
            const query = new URLSearchParams({ order: result.orderNumber, token: result.accessToken });
            setFound({ status: "ready", link: href(`/checkout/success?${query.toString()}`) });
            return;
          }
          if (result.ok && result.status === "pending") setFound({ status: "pending", link: null });
        }
      } catch {
        // Not available on this device: nothing to recover here.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [href]);

  if (!found) return null;
  return (
    <div className="callout callout-success" role="status" data-play-billing-recovery="" style={{ margin: "0.75rem auto", maxWidth: "72rem" }}>
      <p>
        {t(found.status === "ready" ? "playBilling.recoveredReady" : "playBilling.pending")}{" "}
        {found.link ? <a href={found.link}>{t("playBilling.recoveredOpen")}</a> : null}
      </p>
    </div>
  );
}
