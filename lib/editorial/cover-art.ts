/**
 * The cover of an article that has no picture of its own: a drawing chosen from
 * the article's address (or its title). Free, no upload, and always the same for
 * the same article. A picture uploaded in the editor is used instead.
 *
 * Also used by the editor in the browser: no server imports here.
 */
import type { ArtTheme } from "./types";

/** The first rule that fits is used, so special topics come before countries. Words are joined by "-". */
const RULES: [RegExp, ArtTheme][] = [
  [/-(alipay|wechat|payments?|pay|bank)-/, "payment"],
  [/-(hong-kong|macau|singapore|taiwan)-/, "hongkong"],
  [/-(usa|canada|mexico)-.*(canada|mexico|usa)-|-north-america-/, "northamerica"],
  [/-(road-trip|national-parks?|driving|rental-car)-/, "roadtrip"],
  [/-(pocket-wi-?fi|hotspot|tethering|router)-/, "pocketwifi"],
  [/-unlimited-/, "unlimited"],
  [/-\d+-\d+-(\d+-)*days-|-how-many-days-|-long-stay-/, "calendar"],
  [/-(airport|layover|stopover|flights?|transit)-/, "airport"],
  [/-(cruise|ferry|ferries|ship)-/, "cruise"],
  [/-(thailand|vietnam|cambodia|laos)-(and-)?(thailand|vietnam|cambodia|laos)-|-southeast-asia-/, "islandhop"],
  [/-(samsung|galaxy|pixel|xiaomi|huawei|fairphone|motorola|compatible-phones?)-/, "phonesettings"],
  [/-(students?|remote-work|digital-nomads?|business|studying)-/, "laptop"],
  [/-(umrah|hajj|saudi|mecca)-/, "umrah"],
  [/-(dubai|uae|emirates|abu-dhabi)-/, "dubai"],
  [/-(morocco|marrakech)-/, "morocco"],
  [/-(egypt|cairo)-/, "egypt"],
  [/-(bali|indonesia)-/, "bali"],
  [/-(korea|seoul)-/, "korea"],
  [/-(greece|greek|santorini|athens|cyprus)-/, "greece"],
  [/-(japan|tokyo|kyoto)-/, "japan"],
  [/-(vietnam|hanoi)-/, "vietnam"],
  [/-(thailand|bangkok|phuket)-/, "thailand"],
  [/-(turkey|turkiye|istanbul)-/, "turkey"],
  [/-(china|beijing|shanghai)-/, "china"],
  [/-(usa|united-states|new-york|california)-/, "usa"],
  [/-(europe|schengen)-/, "europe"],
  [/-(whatsapp|phone-number|sms|dual-sim)-/, "whatsapp"],
  [/-(how-much-data|data-usage|gigabytes?)-/, "data"],
  [/-(install|installation|set-up|setup|activate|qr-code)-/, "install"],
  [/-(vs|versus|or|compare|compared|difference|roaming)-/, "compare"],
  [/-(islands?|beach|beaches|maldives|caribbean|philippines|hawaii)-/, "beach"],
  [/-(city|cities|london|paris)-/, "city"],
];

const ALT: Partial<Record<ArtTheme, string>> = {
  payment: "Phone with a QR code next to a payment card",
  hongkong: "City skyline at night with a red-sailed boat",
  northamerica: "Mountains, a city tower and a stepped pyramid joined by a route",
  roadtrip: "Car on a desert road between red rocks",
  pocketwifi: "Phone with an eSIM next to a pocket Wi-Fi device",
  unlimited: "Red torii gate next to an infinity sign",
  calendar: "Calendar with marked travel days and a suitcase",
  airport: "Plane above an airport with a SIM card",
  cruise: "Cruise ship at sea",
  islandhop: "Boat between a temple and rocky islands",
  phonesettings: "Phone settings with an eSIM being added",
  laptop: "Laptop with a video call on a desk",
  korea: "Korean palace gate with Seoul's tower behind it",
  greece: "White houses with a blue dome by the sea",
  beach: "Palm trees on a beach",
  city: "City skyline",
  travel: "Globe, plane and suitcase",
};

const words = (value: string) =>
  `-${value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-`;

export function coverArt(article: { slug: string; title: string }): { theme: ArtTheme; alt: string } {
  for (const text of [words(article.slug), words(article.title)]) {
    const theme = RULES.find(([rule]) => rule.test(text))?.[1];
    if (theme) return { theme, alt: ALT[theme] ?? article.title };
  }
  return { theme: "travel", alt: ALT.travel! };
}
