import type { Locale } from "@/lib/i18n/config";
import type { LegalDocKey } from "./types";

/**
 * Android app wording for the passages of the Terms and the Refund policy that
 * describe the website's payment methods (card, Apple Pay, Google Pay, Whop,
 * USDT/crypto). The website shows the documents exactly as written; inside the
 * app (Google Play purchases) each passage below is replaced by its app
 * wording, or hidden when it is `null`. See components/legal-content.tsx and
 * app/android-app-legal.css.
 *
 * Keys are "<section id>:<block index>" or "<section id>:<block index>.<item
 * index>" for a list item. Section ids and block order are the same in every
 * language (lib/legal-content/types.ts), so one key covers all four.
 */
export type AppLegalVariant = Record<Locale, string> | null;

export const APP_LEGAL_VARIANTS: Partial<Record<LegalDocKey, Record<string, AppLegalVariant>>> = {
  terms: {
    // "the payment terms (card and USDT payments);"
    "documents:1.2": null,
    "prices:0": {
      en: "In the Android app you pay through Google Play. Google Play shows the price and any tax that applies in your country before you confirm. We do not add charges after you order.",
      fr: "Dans l'application Android, vous payez via Google Play. Google Play affiche le prix et les éventuelles taxes applicables dans votre pays avant que vous confirmiez. Nous n'ajoutons aucun frais après la commande.",
      es: "En la app de Android, usted paga a través de Google Play. Google Play muestra el precio y los impuestos que correspondan en su país antes de que confirme. No añadimos cargos después del pedido.",
      ar: "في تطبيق أندرويد تدفع عبر Google Play، الذي يعرض السعر وأي ضريبة مطبّقة في بلدك قبل أن تؤكد الشراء. لا نضيف أي رسوم بعد الطلب.",
    },
    // USDT conversion and the unique amount.
    "prices:1": null,
    // Bank, card issuer, wallet or exchange fees, blockchain (gas) fees.
    "prices:2": null,
    "order:0.3": {
      en: "The contract is formed when your payment is confirmed: in the Android app, when Google Play confirms the purchase.",
      fr: "Le contrat est conclu lorsque votre paiement est confirmé : dans l'application Android, lorsque Google Play confirme l'achat.",
      es: "El contrato se celebra cuando se confirma su pago: en la app de Android, cuando Google Play confirma la compra.",
      ar: "ينعقد العقد عند تأكيد دفعتك: في تطبيق أندرويد عندما يؤكد Google Play عملية الشراء.",
    },
    "acceptable-use:1.4": {
      en: "with stolen payment methods or false information;",
      fr: "avec un moyen de paiement volé ou de fausses informations ;",
      es: "con medios de pago robados o datos falsos;",
      ar: "باستخدام وسائل دفع مسروقة أو معلومات كاذبة؛",
    },
    "force-majeure:0": {
      en: "We are not responsible for delays or failures caused by events we could not reasonably prevent. Examples are network outages, government restrictions on mobile services, natural disasters or war. If such an event prevents us from delivering a plan you paid for, we refund you.",
      fr: "Nous ne sommes pas responsables des retards ou défaillances causés par des événements que nous ne pouvions raisonnablement empêcher, par exemple des pannes de réseau, des restrictions publiques des services mobiles, des catastrophes naturelles ou une guerre. Si un tel événement nous empêche de livrer un forfait payé, nous vous remboursons.",
      es: "No respondemos de retrasos o fallos causados por hechos que no pudimos evitar razonablemente, como caídas de red, restricciones públicas de los servicios móviles, catástrofes naturales o guerras. Si un hecho así nos impide entregar un plan pagado, le reembolsamos.",
      ar: "لسنا مسؤولين عن التأخير أو الإخفاق الناجم عن أحداث لم يكن بوسعنا منعها بشكل معقول، مثل انقطاع الشبكات، أو القيود الحكومية على خدمات الهاتف المحمول، أو الكوارث الطبيعية، أو الحروب. وإذا منعنا حدث كهذا من تسليم باقة دفعتَ ثمنها، نردّ إليك المبلغ.",
    },
  },
  refunds: {
    // "for USDT refunds: the wallet address to refund…"
    "how:1.3": null,
    "how:2": {
      en: "Never send us your password, one-time codes or other payment details.",
      fr: "Ne nous envoyez jamais votre mot de passe, vos codes à usage unique ni d'autres données de paiement.",
      es: "Nunca nos envíe su contraseña, códigos de un solo uso ni otros datos de pago.",
      ar: "لا ترسل إلينا أبدًا كلمة مرورك أو رموز الاستخدام لمرة واحدة أو أي بيانات دفع أخرى.",
    },
    "processing:0.1": {
      en: "Purchases made in the Android app are refunded through Google Play, to the payment method you used. Google Play or your bank may take a few more days to show it.",
      fr: "Les achats effectués dans l'application Android sont remboursés via Google Play, sur le moyen de paiement utilisé. Google Play ou votre banque peut mettre quelques jours de plus à l'afficher.",
      es: "Las compras hechas en la app de Android se reembolsan a través de Google Play, en el método de pago que usó. Google Play o su banco pueden tardar unos días más en reflejarlo.",
      ar: "تُردّ مشتريات تطبيق أندرويد عبر Google Play إلى وسيلة الدفع التي استخدمتها، وقد يستغرق ظهورها لدى Google Play أو مصرفك بضعة أيام إضافية.",
    },
    // "USDT payments are refunded in USDT (BEP-20)…"
    "processing:0.2": null,
  },
};

/** The app wording for one document in one language: key -> text, or null to hide. */
export function appLegalVariants(docKey: LegalDocKey, locale: Locale): Record<string, string | null> {
  const table = APP_LEGAL_VARIANTS[docKey];
  if (!table) return {};
  return Object.fromEntries(Object.entries(table).map(([key, variant]) => [key, variant ? variant[locale] : null]));
}
