import type { Locale } from "@/lib/i18n/config";
import type { GuideSection } from "@/lib/guides";

export interface GuideTranslation {
  title: string;
  /** Lead text and search description (120-165 characters). */
  summary: string;
  sections: GuideSection[];
}

/**
 * Guides whose full text exists in other languages. Google shows
 * /ar/guides/what-is-an-esim for the search "esim" (Search Console,
 * 24 Nov - 28 Dec 2026) while its text was still English. Guides without an
 * entry here keep their English text.
 */
const GUIDE_TRANSLATIONS: Readonly<Record<string, Partial<Record<Locale, GuideTranslation>>>> = {
  "what-is-an-esim": {
    ar: {
      title: "ما هي شريحة eSIM وكيف تعمل أثناء السفر؟",
      summary:
        "شرح مبسّط لشريحة eSIM للمسافرين: ما هي، وما الذي تحتاج إليه، وكيف تعمل باقة بيانات السفر مسبقة الدفع، وما الذي لا تشمله، قبل أن تختار باقتك.",
      sections: [
        {
          heading: "شريحة eSIM هي بطاقة SIM رقمية",
          paragraphs: [
            "شريحة eSIM (أي SIM مدمجة) هي شريحة موجودة داخل هاتفك ويمكنها حفظ باقات الهاتف كملفات رقمية. بدلاً من إدخال بطاقة SIM بلاستيكية، تضيف الباقة بمسح رمز QR أو بإدخال رمز التفعيل.",
            "تستطيع معظم الهواتف الحديثة حفظ عدة ملفات eSIM واستخدام ملف واحد أو ملفين في الوقت نفسه، إلى جانب بطاقة SIM العادية إذا كان في الهاتف منفذ لها.",
          ],
        },
        {
          heading: "كيف تعمل شريحة eSIM للسفر",
          paragraphs: [
            "شريحة eSIM للسفر هي باقة بيانات مسبقة الدفع لدولة واحدة أو لمجموعة من الدول. تشتريها عبر الإنترنت، وتثبّتها قبل المغادرة، ثم تتصل بشبكة هاتف شريكة عند وصولك.",
            "لكل باقة كمية بيانات ومدة صلاحية. في ESIMPROVE توضّح صفحة كل باقة الدول المشمولة، والشبكات، وموعد بدء الصلاحية (عند التثبيت أو عند أول اتصال)، وآخر موعد لتفعيلها.",
          ],
          bullets: [
            "اشترِ باقة لوجهتك واستلم رمز QR عبر الإنترنت.",
            "ثبّتها قبل السفر وأنت متصل بشبكة Wi-Fi.",
            "عند الوصول، اختر eSIM لبيانات الهاتف وفعّل تجوال البيانات لهذا الخط.",
          ],
        },
        {
          heading: "ما الذي تحتاج إليه",
          paragraphs: [
            "تحتاج إلى جهاز يدعم eSIM وغير مقفل على شركة اتصالات معيّنة. يعتمد الدعم على الطراز الدقيق وعلى المنطقة التي بيع فيها الجهاز، لذلك تحقّق منه قبل الشراء.",
          ],
        },
        {
          heading: "ما الذي لا تشمله شريحة eSIM المخصصة للبيانات فقط",
          paragraphs: [
            "معظم شرائح eSIM للسفر مخصصة للبيانات فقط، ومنها باقات ESIMPROVE ما لم تذكر صفحة الباقة غير ذلك: لا رقم هاتف محلي، ولا مكالمات أو رسائل SMS، ولا مكالمات طوارئ. أما التطبيقات التي تستخدم الإنترنت، مثل WhatsApp والخرائط والبريد الإلكتروني، فتعمل عبر اتصال البيانات.",
          ],
        },
      ],
    },
    es: {
      title: "¿Qué es una eSIM y cómo funciona en un viaje?",
      summary:
        "Explicación sencilla de la eSIM para viajeros: qué es, qué necesita, cómo funciona un plan de datos prepago para viajar y qué no incluye.",
      sections: [
        {
          heading: "Una eSIM es una tarjeta SIM en formato digital",
          paragraphs: [
            "Una eSIM (SIM integrada) es un chip incorporado en su teléfono que puede guardar planes móviles como perfiles digitales. En lugar de insertar una tarjeta SIM de plástico, añade un plan escaneando un código QR o introduciendo un código de activación.",
            "La mayoría de los teléfonos recientes pueden guardar varios perfiles eSIM y usar uno o dos a la vez, además de una SIM física si el teléfono tiene ranura.",
          ],
        },
        {
          heading: "Cómo funciona una eSIM de viaje",
          paragraphs: [
            "Una eSIM de viaje es un plan de datos prepago para un país o un grupo de países. La compra en línea, la instala antes de salir y se conecta a una red móvil asociada cuando llega.",
            "Cada plan tiene una cantidad de datos y un periodo de validez. En ESIMPROVE, la página de cada plan indica los países cubiertos, las redes, cuándo empieza la validez (al instalar o con la primera conexión) y la fecha límite para activarlo.",
          ],
          bullets: [
            "Compre un plan para su destino y reciba el código QR en línea.",
            "Instálelo antes de viajar, conectado a una red Wi-Fi.",
            "Al llegar, elija la eSIM para los datos móviles y active la itinerancia de datos en esa línea.",
          ],
        },
        {
          heading: "Qué necesita",
          paragraphs: [
            "Un dispositivo compatible con eSIM y libre (no bloqueado por un operador). La compatibilidad depende del modelo exacto y de la región donde se vendió, así que compruébela antes de comprar.",
          ],
        },
        {
          heading: "Qué no incluye una eSIM de viaje solo de datos",
          paragraphs: [
            "La mayoría de las eSIM de viaje, incluidos los planes de ESIMPROVE salvo que la página del plan diga otra cosa, son solo de datos: sin número de teléfono local, sin llamadas ni SMS y sin llamadas de emergencia. Las aplicaciones que usan Internet, como WhatsApp, los mapas y el correo, funcionan con la conexión de datos.",
          ],
        },
      ],
    },
    fr: {
      title: "Qu'est-ce qu'une eSIM ? Son fonctionnement en voyage",
      summary:
        "L'eSIM expliquée simplement aux voyageurs : ce que c'est, ce qu'il vous faut, comment fonctionne un forfait de données prépayé et ce qu'il n'inclut pas.",
      sections: [
        {
          heading: "Une eSIM est une carte SIM au format numérique",
          paragraphs: [
            "Une eSIM (SIM intégrée) est une puce présente dans votre téléphone, capable d'enregistrer des forfaits mobiles sous forme de profils numériques. Au lieu d'insérer une carte SIM en plastique, vous ajoutez un forfait en scannant un code QR ou en saisissant un code d'activation.",
            "La plupart des téléphones récents peuvent enregistrer plusieurs profils eSIM et en utiliser un ou deux à la fois, en plus d'une SIM physique si le téléphone a un emplacement.",
          ],
        },
        {
          heading: "Comment fonctionne une eSIM de voyage",
          paragraphs: [
            "Une eSIM de voyage est un forfait de données prépayé pour un pays ou un groupe de pays. Vous l'achetez en ligne, vous l'installez avant le départ, et elle se connecte à un réseau mobile partenaire à votre arrivée.",
            "Chaque forfait a un volume de données et une durée de validité. Sur ESIMPROVE, la page de chaque forfait indique les pays couverts, les réseaux, le début de la validité (à l'installation ou à la première connexion) et la date limite d'activation.",
          ],
          bullets: [
            "Achetez un forfait pour votre destination et recevez le code QR en ligne.",
            "Installez-le avant de partir, en Wi-Fi.",
            "À l'arrivée, choisissez l'eSIM pour les données mobiles et activez l'itinérance des données sur cette ligne.",
          ],
        },
        {
          heading: "Ce qu'il vous faut",
          paragraphs: [
            "Un appareil compatible eSIM et débloqué (non verrouillé par un opérateur). La compatibilité dépend du modèle exact et de la région où il a été vendu : vérifiez-la avant d'acheter.",
          ],
        },
        {
          heading: "Ce qu'une eSIM de voyage « données uniquement » n'inclut pas",
          paragraphs: [
            "La plupart des eSIM de voyage, y compris les forfaits ESIMPROVE sauf mention contraire sur la page du forfait, sont réservées aux données : pas de numéro de téléphone local, pas d'appels ni de SMS, et pas d'appels d'urgence. Les applications qui utilisent Internet, comme WhatsApp, les cartes et la messagerie, fonctionnent avec la connexion de données.",
          ],
        },
      ],
    },
  },
};

export function guideTranslation(slug: string, locale: Locale): GuideTranslation | undefined {
  return GUIDE_TRANSLATIONS[slug]?.[locale];
}
