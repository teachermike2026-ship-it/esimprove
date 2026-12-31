/**
 * The texts the browser gets.
 *
 * Every page used to carry all ~2,000 texts of its language (135 KB of HTML to
 * download and read before the page answers a tap), most of them only ever
 * written by the server. Interactive components (`useI18n`) need about a third.
 *
 * The groups below are used by server components only, so they stay on the
 * server. The few texts of these groups that a "use client" component does use
 * are listed in KEPT. tests/app-native-feel.test.tsx reads the client code and
 * fails if a text it uses is missing here.
 *
 * The list cannot depend on the page: the layout, and so this dictionary, stays
 * in place when the visitor moves to another page.
 */
const SERVER_ONLY_GROUPS: ReadonlySet<string> = new Set([
  "about",
  "activation",
  "admin",
  "appText",
  "blog",
  "calc",
  "cart",
  "catalog",
  "checkoutEntry",
  "contact",
  "deleteAccount",
  "demo",
  "dest",
  "faq",
  "footer",
  "guest",
  "guides",
  "legal",
  "meta",
  "oauth",
  "order",
  "payment",
  "portal",
  "regions",
  "search",
  "success",
  "unsubscribe",
]);

/** Texts of those groups that interactive components use. */
const KEPT: ReadonlySet<string> = new Set([
  "appText.compatibility.verifyTitle",
  "appText.consent.necessaryBody",
  "catalog.seeAllPlans",
  "contact.emailNote",
  "contact.emailReply",
  "contact.honeypot",
  "contact.message",
  "contact.messagePlaceholder",
  "contact.nameOptional",
  "contact.privacyLink",
  "contact.privacyPrefix",
  "contact.privacySuffix",
  "contact.received",
  "contact.reference",
  "contact.send",
  "contact.sending",
  "contact.subject",
  "demo.previewFormNote",
  "demo.previewSubmit",
  "dest.daysSingle",
  "dest.oneDay",
]);

export function isClientText(key: string): boolean {
  return KEPT.has(key) || !SERVER_ONLY_GROUPS.has(key.slice(0, key.indexOf(".")));
}

const cache = new WeakMap<object, Record<string, string>>();

/** The part of a language's dictionary that interactive components use. */
export function clientDictionary<T extends Record<string, string>>(dictionary: T): T {
  let part = cache.get(dictionary);
  if (!part) {
    part = Object.fromEntries(Object.entries(dictionary).filter(([key]) => isClientText(key)));
    cache.set(dictionary, part);
  }
  return part as T;
}
