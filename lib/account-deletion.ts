/**
 * Entry points of the account-deletion flow (Google Play requires an in-app
 * path and a public web page). Both start the existing privacy-request flow
 * with the "deletion" type preselected.
 */
export const ACCOUNT_DELETION_PAGE_PATH = "/delete-account";
export const ACCOUNT_DELETION_REQUEST_PATH = "/privacy/request?type=deletion";
export const ACCOUNT_DELETION_FORM_ANCHOR = "#privacy-request-form-title";
