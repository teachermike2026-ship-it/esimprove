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

  "appHub.title": "Your eSIMs",
  "appHub.myEsims": "My eSIMs",
  "appHub.myEsimsHint": "QR codes, install details and data plans",
  "appHub.findOrder": "Find an order",
  "appHub.findOrderHint": "Open an order with its access link or code",
  "appHub.installGuide": "Install guide",
  "appHub.installGuideHint": "Step by step on Android",
  "appHub.compatibility": "Is my phone compatible?",
  "appHub.compatibilityHint": "Check eSIM support",
  "appHub.support": "Help and support",
  "appHub.supportHint": "Contact our team",
  "appHub.deleteAccount": "Delete account",
  "appHub.deleteAccountHint": "How to delete your data",
} as const;
