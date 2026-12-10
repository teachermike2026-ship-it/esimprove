import { PRIVACY_REQUEST_TYPES, type PrivacyRequestType } from "@/lib/privacy-requests";

/**
 * Entry points of the account-deletion flow (Google Play requires an in-app
 * path and a public web page). Both start the existing privacy-request flow
 * with the "deletion" type preselected.
 */
export const ACCOUNT_DELETION_PAGE_PATH = "/delete-account";
export const ACCOUNT_DELETION_REQUEST_PATH = "/privacy/request?type=deletion";
export const ACCOUNT_DELETION_FORM_ANCHOR = "#privacy-request-form-title";

/**
 * Narrows a ?type= query value to a known privacy request type. Server-side
 * helper (a "use client" module cannot be called from a server component).
 */
export function privacyRequestTypeFrom(value: string | string[] | undefined): PrivacyRequestType | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  return PRIVACY_REQUEST_TYPES.find((type) => type === candidate);
}
