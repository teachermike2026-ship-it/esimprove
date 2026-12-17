/**
 * Strings for the Android app work: the public account-deletion page, the
 * portal "Delete my account" entry, eSIM manual-install fields and the
 * consumption-only checkout notice. Kept in their own file so they merge
 * cleanly with other dictionary changes.
 *
 * Deletion facts here must match lib/privacy-requests.ts
 * (performRetentionAwareDeletion) and the privacy policy's retention section.
 */
export const enAndroid = {
  "deleteAccount.metaTitle": "Delete your Esimprove account",
  "deleteAccount.metaDescription":
    "How to delete your Esimprove account and personal data, what is deleted, what we must keep and for how long.",
  "deleteAccount.eyebrow": "Account deletion",
  "deleteAccount.heading": "Delete your Esimprove account",
  "deleteAccount.lead":
    "You can ask us to delete your Esimprove account and the personal data linked to it at any time. This applies to the Esimprove website and the Esimprove Android app, which use the same account.",
  "deleteAccount.stepsTitle": "How to request deletion",
  "deleteAccount.step1": "Open the account deletion request form (button below).",
  "deleteAccount.step2":
    "Enter the email address of your Esimprove account. The request type \"Delete my account or personal data\" is already selected.",
  "deleteAccount.step3":
    "Send the request and keep the reference number. If you are signed in with the same email, the request is verified straight away; otherwise we verify your identity before deleting anything.",
  "deleteAccount.step4":
    "We complete the request and you can check its status on the same page with your reference and email.",
  "deleteAccount.ctaSignedIn": "Request deletion of my account",
  "deleteAccount.ctaSignIn": "Sign in first (faster verification)",
  "deleteAccount.ctaForm": "Open the deletion request form",
  "deleteAccount.emailOption":
    "You can also email {email} from the address on your account with the subject \"Delete my account\".",
  "deleteAccount.deletedTitle": "What we delete",
  "deleteAccount.deleted1": "Your name and email address on the account (replaced with an anonymous placeholder)",
  "deleteAccount.deleted2": "Your password and two-step login settings; you are signed out on every device",
  "deleteAccount.deleted3": "Password reset links, in-account notifications and saved consent choices",
  "deleteAccount.deleted4": "Marketing and product-update emails are switched off and you are unsubscribed",
  "deleteAccount.keptTitle": "What we keep, and why",
  "deleteAccount.kept1":
    "Orders, payments, refunds and invoices, for as long as tax and accounting law requires and while a dispute is possible.",
  "deleteAccount.kept2":
    "eSIM details for as long as the related order is kept, so refunds and support remain possible.",
  "deleteAccount.kept3": "Security and audit records of the deletion itself.",
  "deleteAccount.kept4":
    "USDT payments are recorded on a public blockchain, which nobody, including us, can delete.",
  "deleteAccount.timingTitle": "How long it takes",
  "deleteAccount.timingBody":
    "We reply within one month, or sooner if your local law requires it. See the privacy policy for full details.",
  "deleteAccount.beforeTitle": "Before you delete",
  "deleteAccount.beforeBody":
    "Deleting your account does not remove an eSIM that is installed on your phone and does not cancel an active plan. Save any QR codes or activation details you still need first. Refunds follow the refund policy, separately from deletion.",
  "deleteAccount.privacyLink": "Privacy policy",
  "deleteAccount.refundLink": "Refund policy",

  "profile.deleteTitle": "Delete my account",
  "profile.deleteBody":
    "Ask us to delete your account and personal data. Order and invoice records we must keep by law are retained.",
  "profile.deleteCta": "Delete my account",
  "profile.deleteInfo": "What is deleted",

  "activation.smdpLabel": "SM-DP+ address",
  "activation.codeLabel": "Activation code",
  "activation.copySmdp": "Copy SM-DP+ address",
  "activation.copyCode": "Copy activation code",
  "activation.samePhoneNote":
    "Installing on this phone? You cannot scan a code on your own screen: choose \"Enter details manually\" in your phone's eSIM settings and paste these values.",

  "appPurchase.title": "Purchases are not available in the app",
  "appPurchase.body":
    "You can use the app to view your eSIMs, QR codes and orders. Plans cannot be bought inside the app.",
  "appPurchase.portalCta": "Go to My eSIMs",
  "appPurchase.methodTitle": "This payment method is not available in the app",
  "appPurchase.methodBody":
    "You can use the app to view your eSIMs, QR codes and orders. This payment method cannot be used inside the app.",

  "appHub.findOrder": "Find an order",

  // Neutral wording inside the Android app (components/app-text.tsx).
  "appText.faq.a3": "Start with your destination, then compare data allowance, validity, coverage, and price. A short city break usually needs less data than a longer trip with hotspot use. Check the plan details to make sure the plan fits your trip.",
  "appText.faq.a5": "Validity rules differ by provider and product. Some plans start when the eSIM first connects to a network; others start earlier. The exact rule for each plan is shown with the plan details on the plan page.",
  "appText.faq.a6": "Hotspot support depends on the specific plan and network. Check the plan’s capabilities on the plan page. A plan that allows hotspot use on one network may be restricted on another.",
  "appText.faq.a10": "Refund eligibility depends on whether the eSIM has been installed or used and on our published terms. The terms of service and refund policy give the details.",
  "appText.dest.faqPriceA": "ESIMPROVE has {count} prepaid eSIM plans for {country}, from {price} for {cheapest}.",
  "appText.dest.faqActivationWindow": "Unused plans must be activated within {days} days of the order date.",
  "appText.dest.faqDeviceA": "Your phone must support eSIM and be carrier-unlocked. Check the device compatibility guide before you set up an eSIM. If your device turns out to be incompatible before you install the eSIM, you get a full refund.",
  "appText.plan.faqActivationQ": "How do I activate this eSIM?",
  "appText.plan.faqActivationA": "Scan the QR code in your device settings, or enter the activation code manually. The eSIM details appear in your account under My eSIMs. The plan is data only — it does not include calls or SMS.",
  "appText.catalog.coverageNote": "Coverage, network quality, and fair-use limits are set by the provider for each plan. Review the plan details before you set up an eSIM.",
  "appText.catalog.installIncluded": "A QR code and manual activation code, shown in your account under My eSIMs.",
  "appText.catalog.activateWithin": "Activate within {days} days of the order date",
  "appText.oauth.error.unavailable": "That sign-in option is not available right now. Use email and password instead.",
  "appText.oauth.error.failed": "We could not complete the sign-in. Please try again.",
  "appText.about.howBody": "Browse destinations, compare plans, and install your eSIM when it is ready — from first search to connected in a few clear steps.",
  "appText.consent.necessaryBody": "Required for security, sign-in, saved site settings and consent preferences. These cannot be switched off.",
  "appText.compatibility.unlockedBody": "A carrier lock can prevent another provider’s eSIM from working. Confirm the device is unlocked before setting up an eSIM.",
  "appText.compatibility.illustrativeNote": "Device families shown are illustrative examples only. Verify eSIM support directly with the device manufacturer before setting up an eSIM.",
  "appText.compatibility.verifyTitle": "Before installing, confirm eSIM support with the manufacturer and check that the device is carrier-unlocked.",

  // Google Play purchases in the Android app (ANDROID_APP_PURCHASE_MODE=play_billing).
  "appPurchase.playTitle": "Choose a plan",
  "appPurchase.playBody": "In the app, each plan is bought on its own plan page with Google Play.",
  "appPurchase.playCta": "Browse plans",
  "playBilling.priceLabel": "Price on Google Play",
  "playBilling.buy": "Buy with Google Play",
  "playBilling.loading": "Loading the Google Play price…",
  "playBilling.unavailable": "This plan can’t be bought in the app on this device right now.",
  "appCatalogue.notInApp": "This plan isn’t available in the app yet.",
  "appCatalogue.home.lead": "Compare travel eSIM plans by destination. Clear data, validity and coverage — no plastic SIM, no roaming guesswork.",
  "appCatalogue.home.globalBody": "Explore destinations and regions, with data, validity and coverage shown for every plan.",
  "appCatalogue.dest.regionalLine": "{count} plans",
  "appCatalogue.regions.lead": "Explore the regions, find the one that matches your trip and compare plans.",
  "playBilling.working": "Confirming your purchase with Google Play…",
  "playBilling.pending": "Your payment is pending. Your eSIM is delivered as soon as Google Play confirms it.",
  "playBilling.cancelled": "The purchase was not completed. You were not charged.",
  "playBilling.review": "Your purchase is being checked. You get the eSIM, or Google Play refunds you automatically.",
  "playBilling.error": "We couldn’t confirm the purchase yet. If you were charged, you get the eSIM or Google Play refunds you automatically within 3 days. Contact support with your Google Play order number if you need help.",
  "playBilling.recoveredReady": "We found a Google Play purchase that wasn’t finished, and it is now confirmed.",
  "playBilling.recoveredOpen": "Open your order",
  // Android app: no card or USDT wording (safety notes, form hints, delivery FAQ).
  "appPlayOnly.dest.faqDeliveryA": "Once Google Play confirms your purchase, the eSIM is usually ready on your order page within a few minutes, with a QR code and manual installation details.",
  "appPlayOnly.contact.formBody": "Tell us what happened and include your order reference where relevant. We aim to respond as soon as reasonably possible; no specific response time is promised. Do not include passwords or one-time codes.",
  "appPlayOnly.contact.securityNote": "Never share passwords or one-time codes. We will never ask for them.",
  "appPlayOnly.legal.privacyContactNote": "Do not send passwords or authentication codes in a privacy request.",
  "appPlayOnly.privacyRequest.notIncludeBody": "Do not include passwords, one-time authentication codes, or identity-document images in your request. If verification documents are ever needed, we will tell you what is acceptable and why.",
  "appPlayOnly.support.lead": "Open a ticket or continue an existing conversation. Do not include passwords or one-time codes.",
  "appPlayOnly.contact.messagePlaceholder": "Describe the issue, the page or order involved, and what you have already tried. Do not include passwords or one-time codes.",
  "appPlayOnly.privacyRequest.detailsPlaceholder": "Tell us what you need. Do not include passwords or one-time codes.",
  "appPlayOnly.support.messagePlaceholder": "Describe the issue and what you already tried. Do not include passwords or one-time codes.",
  // Android app home "Popular destinations" and the search dropdown (website and app).
  "appHome.popularTitle": "Popular destinations",
  "appHome.fromPrice": "from {price}",
  "appHome.viewAll": "View all destinations",
  "destinationSearch.listLabel": "Matching destinations",
  "destinationSearch.count": "{count} destinations found. Use the up and down arrows to choose, then Enter.",
  "destinationSearch.none": "No matching destination",
  "appSimple.tagline": "Internet for your phone when you travel. No SIM card needed.",
  "appSimple.stepsLabel": "How it works",
  "appSimple.step1": "Choose your country",
  "appSimple.step2Play": "Pay with Google Play",
  "appSimple.step2": "Pay in the app",
  "appSimple.step3": "Scan the QR code and go online",
  "appSimple.searchTitle": "Where are you going?",
  "appSimple.searchPlaceholder": "Type a country",
  "appSimple.compatible": "Is my phone compatible?",
  "appSimple.planLine": "{data} of internet in {country} for {days}",
  "appSimple.planLineDaily": "{data} of internet per day in {country} for {days}",
  "appSimple.planLineUnlimited": "Unlimited internet in {country} for {days}",
  "appSimple.day1": "1 day",
  "appSimple.day2": "2 days",
  "appSimple.daysFew": "{count} days",
  "appSimple.daysMany": "{count} days",
  "appTabs.shop": "Shop",
  "appTabs.esims": "My eSIMs",
  "appTabs.help": "Help",
  "appTabs.account": "Account",
  "appTabs.label": "App navigation",
  "appTabs.menuTitle": "Settings and information",
  "appTabs.theme": "Dark or light mode",
} as const;
