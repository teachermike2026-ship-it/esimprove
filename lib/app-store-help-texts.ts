/**
 * Texts of the Store's two help sheets (components/app-shop/store-help.tsx).
 * Kept out of the main dictionaries on purpose: those are sent with every page,
 * these are downloaded only with the sheets.
 */
import type { Locale } from "@/lib/i18n/config";

/** "yes", "no", or "check": only some of these phones have eSIM. */
export type Support = "yes" | "no" | "check";
export const PHONE_BRANDS = ["iphone", "samsung", "pixel", "other"] as const;
export type PhoneBrand = (typeof PHONE_BRANDS)[number];

/** Model groups of each brand, in the order of `models` in the texts. */
export const PHONE_SUPPORT: Record<PhoneBrand, readonly Support[]> = {
  iphone: ["yes", "yes", "yes", "no", "no"],
  samsung: ["yes", "yes", "yes", "check", "no"],
  pixel: ["yes", "no"],
  other: ["check", "check"],
};

export interface HelpTexts {
  phoneTitle: string;
  tip: string;
  pick: string;
  support: Record<Support, string>;
  brands: Record<PhoneBrand, { name: string; models: readonly string[]; note: string }>;
  locked: string;
  howTitle: string;
  steps: readonly { title: string; text: string }[];
  back: string;
  next: string;
  again: string;
}

export const helpTexts: Record<Locale, HelpTexts> = {
  en: {
    phoneTitle: "Does my phone support eSIM?",
    tip: "Dial *#06#. If you see an EID number, your phone supports eSIM.",
    pick: "Or pick your phone brand:",
    support: { yes: "Yes", no: "No", check: "Check" },
    brands: {
      iphone: {
        name: "iPhone",
        models: ["iPhone 11 to iPhone 17, iPhone Air", "iPhone XS, XS Max, XR", "iPhone SE (2020 and 2022)", "iPhone X, 8 and older", "iPhone SE (2016)"],
        note: "Most iPhones sold in mainland China have no eSIM.",
      },
      samsung: {
        name: "Samsung",
        models: ["Galaxy S20 and newer S phones", "Galaxy Z Fold and Z Flip", "Galaxy Note 20", "Galaxy A phones", "Galaxy S10 and older"],
        note: "Only some Galaxy A phones have eSIM. Some models sold in China, Hong Kong, South Korea or the USA have none.",
      },
      pixel: {
        name: "Google Pixel",
        models: ["Pixel 3 and newer", "Pixel 2 and older"],
        note: "A few Pixel 3 and 3a phones have no eSIM, depending on where they were sold.",
      },
      other: {
        name: "Other",
        models: ["Newer Motorola, Xiaomi, OPPO, Sony, Nothing…", "Older or low-cost phones"],
        note: "Not every model has eSIM. Dial *#06#, or look for “Add eSIM” in your phone’s mobile network settings.",
      },
    },
    locked: "Your phone must also be unlocked. Phones locked to one carrier, and some regional models, may not work.",
    howTitle: "How eSIM works",
    steps: [
      { title: "Choose your plan", text: "Pick your country, how much data and how many days." },
      { title: "Scan the QR code", text: "Add the eSIM in your phone settings. Do it before you travel, on Wi-Fi." },
      { title: "Get online when you land", text: "Turn on the eSIM and its data roaming. Your phone joins a local network." },
    ],
    back: "Back",
    next: "Next",
    again: "Start again",
  },
  es: {
    phoneTitle: "¿Mi teléfono admite eSIM?",
    tip: "Marca *#06#. Si ves un número EID, tu teléfono admite eSIM.",
    pick: "O elige la marca de tu teléfono:",
    support: { yes: "Sí", no: "No", check: "Comprobar" },
    brands: {
      iphone: {
        name: "iPhone",
        models: ["iPhone 11 a iPhone 17, iPhone Air", "iPhone XS, XS Max, XR", "iPhone SE (2020 y 2022)", "iPhone X, 8 y anteriores", "iPhone SE (2016)"],
        note: "La mayoría de los iPhone vendidos en China continental no tienen eSIM.",
      },
      samsung: {
        name: "Samsung",
        models: ["Galaxy S20 y modelos S posteriores", "Galaxy Z Fold y Z Flip", "Galaxy Note 20", "Galaxy A", "Galaxy S10 y anteriores"],
        note: "Solo algunos Galaxy A tienen eSIM. Algunos modelos vendidos en China, Hong Kong, Corea del Sur o EE. UU. no la tienen.",
      },
      pixel: {
        name: "Google Pixel",
        models: ["Pixel 3 y posteriores", "Pixel 2 y anteriores"],
        note: "Algunos Pixel 3 y 3a no tienen eSIM, según dónde se vendieron.",
      },
      other: {
        name: "Otro",
        models: ["Motorola, Xiaomi, OPPO, Sony, Nothing… recientes", "Teléfonos antiguos o económicos"],
        note: "No todos los modelos tienen eSIM. Marca *#06# o busca «Añadir eSIM» en los ajustes de red móvil.",
      },
    },
    locked: "Tu teléfono también debe estar libre. Los teléfonos bloqueados por un operador y algunos modelos regionales pueden no funcionar.",
    howTitle: "Cómo funciona la eSIM",
    steps: [
      { title: "Elige tu plan", text: "Elige el país, la cantidad de datos y los días." },
      { title: "Escanea el código QR", text: "Añade la eSIM en los ajustes del teléfono. Hazlo antes de viajar, con Wi-Fi." },
      { title: "Conéctate al aterrizar", text: "Activa la eSIM y su itinerancia de datos. Tu teléfono se une a una red local." },
    ],
    back: "Atrás",
    next: "Siguiente",
    again: "Ver otra vez",
  },
  fr: {
    phoneTitle: "Mon téléphone est-il compatible eSIM ?",
    tip: "Composez *#06#. Si un numéro EID s’affiche, votre téléphone est compatible eSIM.",
    pick: "Ou choisissez la marque de votre téléphone :",
    support: { yes: "Oui", no: "Non", check: "À vérifier" },
    brands: {
      iphone: {
        name: "iPhone",
        models: ["iPhone 11 à iPhone 17, iPhone Air", "iPhone XS, XS Max, XR", "iPhone SE (2020 et 2022)", "iPhone X, 8 et plus anciens", "iPhone SE (2016)"],
        note: "La plupart des iPhone vendus en Chine continentale n’ont pas d’eSIM.",
      },
      samsung: {
        name: "Samsung",
        models: ["Galaxy S20 et modèles S plus récents", "Galaxy Z Fold et Z Flip", "Galaxy Note 20", "Galaxy A", "Galaxy S10 et plus anciens"],
        note: "Seuls certains Galaxy A ont l’eSIM. Certains modèles vendus en Chine, à Hong Kong, en Corée du Sud ou aux États-Unis ne l’ont pas.",
      },
      pixel: {
        name: "Google Pixel",
        models: ["Pixel 3 et plus récents", "Pixel 2 et plus anciens"],
        note: "Quelques Pixel 3 et 3a n’ont pas d’eSIM, selon le pays de vente.",
      },
      other: {
        name: "Autre",
        models: ["Motorola, Xiaomi, OPPO, Sony, Nothing… récents", "Téléphones anciens ou d’entrée de gamme"],
        note: "Tous les modèles n’ont pas l’eSIM. Composez *#06# ou cherchez « Ajouter une eSIM » dans les réglages du réseau mobile.",
      },
    },
    locked: "Votre téléphone doit aussi être débloqué. Les téléphones verrouillés par un opérateur et certains modèles régionaux peuvent ne pas fonctionner.",
    howTitle: "Comment fonctionne l’eSIM",
    steps: [
      { title: "Choisissez votre forfait", text: "Choisissez le pays, la quantité de données et le nombre de jours." },
      { title: "Scannez le code QR", text: "Ajoutez l’eSIM dans les réglages du téléphone. Faites-le avant le départ, en Wi-Fi." },
      { title: "Connectez-vous à l’arrivée", text: "Activez l’eSIM et ses données en itinérance. Votre téléphone rejoint un réseau local." },
    ],
    back: "Retour",
    next: "Suivant",
    again: "Revoir",
  },
  ar: {
    phoneTitle: "هل يدعم هاتفي eSIM؟",
    tip: "اتصل بالرمز \u2066*#06#\u2069. إذا ظهر لك رقم EID، فهاتفك يدعم eSIM.",
    pick: "أو اختر نوع هاتفك:",
    support: { yes: "نعم", no: "لا", check: "تحقّق" },
    brands: {
      iphone: {
        name: "iPhone",
        models: ["من iPhone 11 إلى iPhone 17 وiPhone Air", "iPhone XS وXS Max وXR", "iPhone SE (2020 و2022)", "iPhone X و8 والأقدم", "iPhone SE (2016)"],
        note: "معظم أجهزة iPhone المباعة في البر الرئيسي للصين لا تدعم eSIM.",
      },
      samsung: {
        name: "Samsung",
        models: ["Galaxy S20 وهواتف S الأحدث", "Galaxy Z Fold وZ Flip", "Galaxy Note 20", "هواتف Galaxy A", "Galaxy S10 والأقدم"],
        note: "بعض هواتف Galaxy A فقط تدعم eSIM. وبعض الطرازات المباعة في الصين أو هونغ كونغ أو كوريا الجنوبية أو الولايات المتحدة لا تدعمها.",
      },
      pixel: {
        name: "Google Pixel",
        models: ["Pixel 3 والأحدث", "Pixel 2 والأقدم"],
        note: "عدد قليل من هواتف Pixel 3 و3a لا يدعم eSIM، حسب بلد البيع.",
      },
      other: {
        name: "نوع آخر",
        models: ["هواتف Motorola وXiaomi وOPPO وSony وNothing الحديثة", "الهواتف القديمة أو منخفضة السعر"],
        note: "ليست كل الطرازات تدعم eSIM. اتصل بالرمز \u2066*#06#\u2069 أو ابحث عن «إضافة eSIM» في إعدادات شبكة الجوال.",
      },
    },
    locked: "يجب أن يكون هاتفك أيضًا غير مقفل. قد لا تعمل الهواتف المقفلة على شركة اتصالات واحدة وبعض الطرازات الإقليمية.",
    howTitle: "كيف تعمل eSIM",
    steps: [
      { title: "اختر باقتك", text: "اختر البلد وكمية البيانات وعدد الأيام." },
      { title: "امسح رمز QR", text: "أضف شريحة eSIM من إعدادات الهاتف. افعل ذلك قبل السفر وعبر Wi-Fi." },
      { title: "اتصل بالإنترنت عند الوصول", text: "شغّل شريحة eSIM وتجوال البيانات الخاص بها، فيتصل هاتفك بشبكة محلية." },
    ],
    back: "السابق",
    next: "التالي",
    again: "من البداية",
  },
};
