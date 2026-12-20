import type { Locale } from "@/lib/i18n/config";
import type { LegalDocKey } from "./types";

/**
 * Android app wording for the passages of the legal pages linked in the app
 * (Terms, Refunds, Privacy, eSIM service, Cookies, Accessibility) that describe the website's payment methods (card, Apple Pay, Google Pay, Whop,
 * USDT/crypto). The website shows the documents exactly as written; inside the
 * app (Google Play purchases) each passage below is replaced by its app
 * wording, or hidden when it is `null`. See components/legal-content.tsx and
 * app/android-app-legal.css.
 *
 * Keys are "<section id>:<block index>", "<section id>:<block index>.<item
 * index>" for a list item, or "<section id>:<block index>r<row index>" for a
 * table row (the app wording is then one string per cell). Section ids and block order are the same in every
 * language (lib/legal-content/types.ts), so one key covers all four.
 */
export type AppLegalVariant = Record<Locale, string> | Record<Locale, readonly string[]> | null;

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
  privacy: {
    // Table row "Card payment data".
    "data:0r2": {
      en: ["Google Play purchase data", "the product, purchase status and Google's order reference and purchase token. **We never receive your payment details.**", "Google Play"],
      fr: ["Achat Google Play", "le produit, le statut de l'achat, la référence de commande et le jeton d'achat de Google. **Nous ne recevons jamais vos données de paiement.**", "Google Play"],
      es: ["Compra en Google Play", "el producto, el estado de la compra, la referencia del pedido y el token de compra de Google. **Nunca recibimos sus datos de pago.**", "Google Play"],
      ar: ["بيانات الشراء عبر Google Play", "المنتج وحالة الشراء ومرجع الطلب ورمز الشراء لدى Google. **لا نتلقى بيانات الدفع الخاصة بك أبدًا.**", "Google Play"],
    },
    // Table row "USDT payment data".
    "data:0r3": null,
    // Table row "NodeReal (blockchain data provider)".
    "recipients:1r3": null,
    // Table row "Whop (card payment provider)".
    "recipients:1r4": {
      en: ["Google (Google Play)", "Processes purchases made in the Android app", "The product and purchase status, plus Google's order reference and purchase token. Google handles the payment itself; Google's own privacy policy applies."],
      fr: ["Google (Google Play)", "Traitement des achats effectués dans l'application Android", "Le produit et le statut de l'achat, avec la référence de commande et le jeton d'achat de Google. Google gère le paiement lui-même ; la politique de confidentialité de Google s'applique."],
      es: ["Google (Google Play)", "Procesa las compras hechas en la app de Android", "El producto y el estado de la compra, junto con la referencia del pedido y el token de compra de Google. Google gestiona el pago; se aplica la política de privacidad de Google."],
      ar: ["Google (Google Play)", "معالجة عمليات الشراء في تطبيق أندرويد", "المنتج وحالة الشراء، إضافة إلى مرجع الطلب ورمز الشراء لدى Google. تتولى Google عملية الدفع نفسها، وتنطبق سياسة الخصوصية الخاصة بـ Google."],
    },
    // "Public blockchain. If you pay with USDT…"
    "recipients:3": null,
    "security:0": {
      en: "We protect data with measures such as encrypted connections, hashed passwords and session tokens, encrypted administrator secrets, access controls, signed payment notifications and audit logs. We never receive your payment details: Google Play handles them.",
      fr: "Nous protégeons les données par des mesures telles que des connexions chiffrées, le hachage des mots de passe et des jetons de session, le chiffrement des secrets d'administration, des contrôles d'accès, des notifications de paiement signées et des journaux d'audit. Nous ne recevons jamais vos données de paiement : Google Play les traite.",
      es: "Protegemos los datos con medidas como conexiones cifradas, contraseñas y tokens de sesión guardados con hash, secretos de administración cifrados, controles de acceso, notificaciones de pago firmadas y registros de auditoría. Nunca recibimos sus datos de pago: los gestiona Google Play.",
      ar: "نحمي البيانات بتدابير مثل الاتصالات المشفّرة، وتخزين كلمات المرور ورموز الجلسات في صورة تجزئة، وتشفير الأسرار الإدارية، وضوابط الوصول، وإشعارات الدفع الموقّعة، وسجلات التدقيق. ولا نتلقى أبدًا بيانات الدفع الخاصة بك، إذ يتولاها Google Play.",
    },
  },
  esim: {
    "delivery:0": {
      en: "We order your eSIM from our supplier as soon as your payment is confirmed. In the Android app, payment is confirmed when Google Play confirms the purchase. The eSIM details usually appear on your order page within a few minutes.",
      fr: "Nous commandons votre eSIM auprès de notre fournisseur dès la confirmation du paiement. Dans l'application Android, le paiement est confirmé lorsque Google Play confirme l'achat. Les détails de l'eSIM apparaissent généralement sur votre page de commande en quelques minutes.",
      es: "Pedimos su eSIM al proveedor en cuanto se confirma el pago. En la app de Android, el pago se confirma cuando Google Play confirma la compra. Los datos de la eSIM suelen aparecer en la página de su pedido en pocos minutos.",
      ar: "نطلب الـeSIM الخاصة بك من المورّد فور تأكيد الدفع. في تطبيق أندرويد يُؤكَّد الدفع عندما يؤكد Google Play عملية الشراء، وتظهر تفاصيل الـeSIM عادةً في صفحة طلبك خلال بضع دقائق.",
    },
  },
  cookies: {
    // "When card payment is available… payment form… (Whop)… its own cookies"
    "third-party:0": {
      en: "In the Android app, purchases go through Google Play. We do not load a payment form or any payment provider's cookies in the app.",
      fr: "Dans l'application Android, les achats passent par Google Play. Nous n'y chargeons aucun formulaire de paiement ni cookie de prestataire de paiement.",
      es: "En la app de Android, las compras se hacen a través de Google Play. En la app no cargamos ningún formulario de pago ni cookies de proveedores de pago.",
      ar: "في تطبيق أندرويد تتم عمليات الشراء عبر Google Play، ولا نحمّل في التطبيق أي نموذج دفع أو ملفات تعريف ارتباط لمزوّدي الدفع.",
    },
  },
  accessibility: {
    // "…such as supplier plan descriptions and the card payment form…"
    "limits:0": {
      en: "Some content comes from third parties, such as supplier plan descriptions and the Google Play purchase screen, and may not meet the same standard. Plan feature text from our supplier is currently shown in English.",
      fr: "Certains contenus proviennent de tiers, comme les descriptions de forfaits du fournisseur ou l'écran d'achat Google Play, et peuvent ne pas atteindre le même niveau. Les caractéristiques des forfaits fournies par notre fournisseur sont actuellement affichées en anglais.",
      es: "Parte del contenido procede de terceros, como las descripciones de planes del proveedor o la pantalla de compra de Google Play, y puede no alcanzar el mismo nivel. Las características de los planes que facilita el proveedor se muestran por ahora en inglés.",
      ar: "يأتي بعض المحتوى من أطراف أخرى، مثل أوصاف الباقات من المورّد وشاشة الشراء في Google Play، وقد لا يرقى إلى المستوى نفسه. كما تُعرض حاليًا خصائص الباقات الواردة من المورّد باللغة الإنجليزية.",
    },
  },
};

/**
 * App wording that has nothing to do with payments: how consent works. The app
 * shows no cookie banner, so the website's passage about it would be wrong there.
 */
export const APP_COOKIE_CONSENT_VARIANTS: Record<string, Record<Locale, string>> = {
  // "On your first visit, a banner lets you reject, accept or choose…"
  "consent:0": {
    en: "The Android app shows no cookie banner. Optional analytics is off and does not load unless you turn it on yourself. You can turn it on or off at any time with **Cookie settings** in the Profile tab. This does not affect the cart, checkout or your account.",
    fr: "L'application Android n'affiche pas de bandeau de cookies. Les statistiques facultatives sont désactivées et ne se chargent que si vous les activez vous-même. Vous pouvez les activer ou les désactiver à tout moment avec **Paramètres des cookies** dans l'onglet Profil. Cela n'a aucun effet sur le panier, le paiement ou votre compte.",
    es: "La app de Android no muestra ningún aviso de cookies. Las analíticas opcionales están desactivadas y no se cargan salvo que usted las active. Puede activarlas o desactivarlas en cualquier momento con **Configuración de cookies** en la pestaña Perfil. Esto no afecta al carrito, al pago ni a su cuenta.",
    ar: "لا يعرض تطبيق أندرويد أي شريط لملفات تعريف الارتباط. التحليلات الاختيارية متوقفة ولا تُحمَّل إلا إذا فعّلتها بنفسك. يمكنك تفعيلها أو إيقافها في أي وقت من **إعدادات ملفات تعريف الارتباط** في تبويب الملف الشخصي. ولا يؤثر ذلك في السلة أو الدفع أو حسابك.",
  },
};

export function appCookieConsentVariants(locale: Locale): Record<string, string> {
  return Object.fromEntries(Object.entries(APP_COOKIE_CONSENT_VARIANTS).map(([key, variant]) => [key, variant[locale]]));
}

/**
 * The website's payment terms page describes only card and USDT payments. In
 * the Android app the whole document is replaced by this note.
 */
export const APP_PAYMENTS_PAGE_NOTE: Record<Locale, string> = {
  en: "In the Android app you buy plans with Google Play. Google Play takes the payment, shows the price and any tax before you confirm, and sends you the receipt. Refunds for app purchases go through Google Play; see the [refund policy](/legal/refunds).",
  fr: "Dans l'application Android, vous achetez les forfaits avec Google Play. Google Play encaisse le paiement, affiche le prix et les éventuelles taxes avant que vous confirmiez, et vous envoie le reçu. Les remboursements des achats effectués dans l'application passent par Google Play ; voir la [politique de remboursement](/legal/refunds).",
  es: "En la app de Android compra los planes con Google Play. Google Play cobra el pago, muestra el precio y los impuestos antes de que confirme y le envía el recibo. Los reembolsos de las compras hechas en la app se tramitan a través de Google Play; consulte la [política de reembolso](/legal/refunds).",
  ar: "في تطبيق أندرويد تشتري الباقات عبر Google Play، الذي يتولى الدفع ويعرض السعر وأي ضريبة قبل أن تؤكد ويرسل إليك الإيصال. أما استرداد مشتريات التطبيق فيتم عبر Google Play؛ راجع [سياسة الاسترداد](/legal/refunds).",
};

/**
 * App wording for rows of the "Seller information" table shown on every legal
 * page, by row index (the rows are in the same order in every language). Row 2
 * is the operator's legal name; the app drops "…before card payments are
 * enabled".
 */
export const APP_PROFILE_VARIANTS: Record<number, Record<Locale, string>> = {
  2: {
    en: "Not yet published.",
    fr: "Pas encore publié.",
    es: "Aún no publicado.",
    ar: "لم يُنشر بعد.",
  },
};

/** The app wording for the seller information rows in one language: row index -> text. */
export function appProfileVariants(locale: Locale): Record<number, string> {
  return Object.fromEntries(Object.entries(APP_PROFILE_VARIANTS).map(([row, variant]) => [row, variant[locale]]));
}

/** The app wording for one document in one language: key -> text (cells for a table row), or null to hide. */
export function appLegalVariants(docKey: LegalDocKey, locale: Locale): Record<string, string | readonly string[] | null> {
  const table = APP_LEGAL_VARIANTS[docKey];
  if (!table) return {};
  return Object.fromEntries(Object.entries(table).map(([key, variant]) => [key, variant ? variant[locale] : null]));
}
