import { COOKIE_CONSENT_STORAGE_KEY, CONSENT_VALIDITY_DAYS } from "@/lib/legal";

/** <html> attribute present when a valid privacy choice is already stored. */
export const CONSENT_SET_ATTRIBUTE = "data-consent-set";

/**
 * Inline script for <body>. The server does not know a visitor's choice, so the
 * cookie banner is in every page's HTML and used to flash on each page until
 * the scripts had loaded, also for people who had answered it long ago. This
 * marks the page before the first paint when a valid choice is stored (same
 * rules as consentIsCurrent: version and age), and app/android-app-native.css
 * keeps the banner hidden. It only hides: ConsentManager still decides, and
 * removes the mark when a choice is needed again.
 */
export function consentBootScript(version: string): string {
  return (
    `(function(){try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(COOKIE_CONSENT_STORAGE_KEY)})||"null");` +
    `if(!c||c.version!==${JSON.stringify(version).replace(/</g, "\\u003c")}||!c.categories)return;` +
    `var a=Date.now()-Date.parse(c.timestamp);` +
    `if(a>=-300000&&a<=${CONSENT_VALIDITY_DAYS * 24 * 60 * 60 * 1000})` +
    `document.documentElement.setAttribute(${JSON.stringify(CONSENT_SET_ATTRIBUTE)},"")}catch(e){}})()`
  );
}
