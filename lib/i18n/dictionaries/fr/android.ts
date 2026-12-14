import type { enAndroid } from "../en-android";

export const android: Record<keyof typeof enAndroid, string> = {
  "deleteAccount.metaTitle": "Supprimer votre compte Esimprove",
  "deleteAccount.metaDescription":
    "Comment supprimer votre compte Esimprove et vos données personnelles, ce qui est supprimé, ce que nous devons conserver et pendant combien de temps.",
  "deleteAccount.eyebrow": "Suppression du compte",
  "deleteAccount.heading": "Supprimer votre compte Esimprove",
  "deleteAccount.lead":
    "Vous pouvez à tout moment nous demander de supprimer votre compte Esimprove et les données personnelles qui y sont liées. Cela concerne le site Esimprove et l'application Android Esimprove, qui utilisent le même compte.",
  "deleteAccount.stepsTitle": "Comment demander la suppression",
  "deleteAccount.step1": "Ouvrez le formulaire de demande de suppression (bouton ci-dessous).",
  "deleteAccount.step2":
    "Saisissez l'adresse e-mail de votre compte Esimprove. Le type de demande « Supprimer mon compte ou mes données personnelles » est déjà sélectionné.",
  "deleteAccount.step3":
    "Envoyez la demande et conservez le numéro de référence. Si vous êtes connecté avec la même adresse e-mail, la demande est vérifiée immédiatement ; sinon, nous vérifions votre identité avant toute suppression.",
  "deleteAccount.step4":
    "Nous traitons la demande et vous pouvez suivre son état sur la même page avec votre référence et votre e-mail.",
  "deleteAccount.ctaSignedIn": "Demander la suppression de mon compte",
  "deleteAccount.ctaSignIn": "Se connecter d'abord (vérification plus rapide)",
  "deleteAccount.ctaForm": "Ouvrir le formulaire de suppression",
  "deleteAccount.emailOption":
    "Vous pouvez aussi écrire à {email} depuis l'adresse de votre compte, avec l'objet « Supprimer mon compte ».",
  "deleteAccount.deletedTitle": "Ce que nous supprimons",
  "deleteAccount.deleted1": "Le nom et l'adresse e-mail du compte (remplacés par une valeur anonyme)",
  "deleteAccount.deleted2": "Votre mot de passe et la connexion en deux étapes ; vous êtes déconnecté sur tous les appareils",
  "deleteAccount.deleted3": "Les liens de réinitialisation, les notifications du compte et les choix de consentement enregistrés",
  "deleteAccount.deleted4": "Les e-mails marketing et d'actualités sont désactivés et vous êtes désabonné",
  "deleteAccount.keptTitle": "Ce que nous conservons, et pourquoi",
  "deleteAccount.kept1":
    "Les commandes, paiements, remboursements et factures, aussi longtemps que le droit fiscal et comptable l'exige et tant qu'un litige est possible.",
  "deleteAccount.kept2":
    "Les détails des eSIM tant que la commande correspondante est conservée, pour permettre remboursements et assistance.",
  "deleteAccount.kept3": "Les journaux de sécurité et d'audit de la suppression elle-même.",
  "deleteAccount.kept4":
    "Les paiements en USDT sont inscrits sur une blockchain publique que personne, nous compris, ne peut effacer.",
  "deleteAccount.timingTitle": "Délai",
  "deleteAccount.timingBody":
    "Nous répondons sous un mois, ou plus tôt si la loi de votre pays l'exige. Voir la politique de confidentialité pour les détails.",
  "deleteAccount.beforeTitle": "Avant de supprimer",
  "deleteAccount.beforeBody":
    "La suppression du compte ne retire pas une eSIM installée sur votre téléphone et n'annule pas un forfait actif. Enregistrez d'abord les QR codes ou les informations d'activation dont vous avez encore besoin. Les remboursements suivent la politique de remboursement, indépendamment de la suppression.",
  "deleteAccount.privacyLink": "Politique de confidentialité",
  "deleteAccount.refundLink": "Politique de remboursement",

  "profile.deleteTitle": "Supprimer mon compte",
  "profile.deleteBody":
    "Demandez la suppression de votre compte et de vos données personnelles. Les commandes et factures que la loi nous oblige à garder sont conservées.",
  "profile.deleteCta": "Supprimer mon compte",
  "profile.deleteInfo": "Ce qui est supprimé",

  "activation.smdpLabel": "Adresse SM-DP+",
  "activation.codeLabel": "Code d'activation",
  "activation.copySmdp": "Copier l'adresse SM-DP+",
  "activation.copyCode": "Copier le code d'activation",
  "activation.samePhoneNote":
    "Installation sur ce téléphone ? Vous ne pouvez pas scanner un code affiché sur votre propre écran : choisissez « Saisir les informations manuellement » dans les réglages eSIM et collez ces valeurs.",

  "appPurchase.title": "Les achats ne sont pas disponibles dans l'application",
  "appPurchase.body":
    "L'application permet de consulter vos eSIM, QR codes et commandes. Les forfaits ne peuvent pas être achetés dans l'application.",
  "appPurchase.portalCta": "Aller à Mes eSIM",
  "appPurchase.methodTitle": "Ce moyen de paiement n'est pas disponible dans l'application",
  "appPurchase.methodBody":
    "L'application permet de consulter vos eSIM, QR codes et commandes. Ce moyen de paiement ne peut pas être utilisé dans l'application.",

  "appHub.findOrder": "Retrouver une commande",

  // Neutral wording inside the Android app (components/app-text.tsx).
  "appText.faq.a3": "Commencez par votre destination, puis comparez la quantité de données, la validité, la couverture et le prix. Un court séjour nécessite généralement moins de données qu'un voyage plus long avec utilisation du point de partage. Vérifiez les détails du forfait pour vous assurer qu'il convient à votre voyage.",
  "appText.faq.a5": "Les règles de validité varient selon le fournisseur et le produit. Certains forfaits commencent lorsque l'eSIM se connecte pour la première fois à un réseau ; d'autres commencent plus tôt. La règle exacte de chaque forfait est indiquée dans les détails du forfait sur la page du forfait.",
  "appText.faq.a6": "Le support du point de partage dépend du forfait et du réseau spécifiques. Vérifiez les capacités du forfait sur la page du forfait. Un forfait qui autorise le point de partage sur un réseau peut être restreint sur un autre.",
  "appText.faq.a10": "L'éligibilité au remboursement dépend de savoir si l'eSIM a été installée ou utilisée et de nos conditions publiées. Les conditions de service et la politique de remboursement donnent le détail.",
  "appText.dest.faqPriceA": "ESIMPROVE propose {count} forfaits eSIM prépayés pour {country}, dès {price} pour {cheapest}.",
  "appText.dest.faqActivationWindow": "Un forfait non utilisé doit être activé dans les {days} jours suivant la date de la commande.",
  "appText.dest.faqDeviceA": "Votre téléphone doit prendre en charge l'eSIM et être désimlocké. Consultez le guide de compatibilité avant de configurer une eSIM. Si votre appareil s'avère incompatible avant l'installation de l'eSIM, vous êtes remboursé intégralement.",
  "appText.plan.faqActivationQ": "Comment activer cette eSIM ?",
  "appText.plan.faqActivationA": "Scannez le code QR dans les paramètres de votre appareil ou saisissez le code d'activation manuellement. Les informations de l'eSIM apparaissent dans votre compte, dans Mes eSIM. Le forfait est données uniquement — il n'inclut pas les appels ni les SMS.",
  "appText.catalog.coverageNote": "La couverture, la qualité du réseau et les limites d’usage équitable sont définies par le fournisseur pour chaque forfait. Consultez les détails du forfait avant de configurer une eSIM.",
  "appText.catalog.installIncluded": "Un QR code et un code d’activation manuel, affichés dans votre compte, dans Mes eSIM.",
  "appText.catalog.activateWithin": "À activer dans les {days} jours suivant la date de la commande",
  "appText.oauth.error.unavailable": "Cette option de connexion n'est pas disponible pour le moment. Utilisez votre e-mail et votre mot de passe.",
  "appText.oauth.error.failed": "Impossible de terminer la connexion. Réessayez.",
  "appText.about.howBody": "Parcourez les destinations, comparez les forfaits et installez votre eSIM quand elle est prête — de la première recherche à la connexion en quelques étapes claires.",
  "appText.consent.necessaryBody": "Requis pour la sécurité, la connexion, les réglages enregistrés du site et les préférences de consentement. Ne peuvent pas être désactivés.",
  "appText.compatibility.unlockedBody": "Un verrouillage opérateur peut empêcher l’eSIM d’un autre fournisseur de fonctionner. Confirmez que l’appareil est débloqué avant de configurer une eSIM.",
  "appText.compatibility.illustrativeNote": "Les familles d’appareils indiquées sont des exemples illustratifs uniquement. Vérifiez la prise en charge eSIM directement auprès du fabricant avant de configurer une eSIM.",
  "appText.compatibility.verifyTitle": "Avant l’installation, confirmez la prise en charge eSIM auprès du fabricant et vérifiez que l’appareil est débloqué opérateur.",

  // Google Play purchases in the Android app (ANDROID_APP_PURCHASE_MODE=play_billing).
  "appPurchase.playTitle": "Choisissez un forfait",
  "appPurchase.playBody": "Dans l’app, chaque forfait s’achète sur sa propre page avec Google Play.",
  "appPurchase.playCta": "Voir les forfaits",
  "playBilling.priceLabel": "Prix sur Google Play",
  "playBilling.buy": "Acheter avec Google Play",
  "playBilling.loading": "Chargement du prix Google Play…",
  "playBilling.unavailable": "Ce forfait ne peut pas être acheté dans l’app sur cet appareil pour le moment.",
  "appCatalogue.notInApp": "Ce forfait n’est pas encore disponible dans l’app.",
  "appCatalogue.home.lead": "Comparez les forfaits eSIM de voyage par destination. Données, validité et couverture claires — sans SIM physique, sans deviner le roaming.",
  "appCatalogue.home.globalBody": "Explorez destinations et régions, avec données, validité et couverture pour chaque forfait.",
  "appCatalogue.dest.regionalLine": "{count} forfaits",
  "appCatalogue.regions.lead": "Explorez les régions, trouvez celle qui correspond à votre voyage et comparez les forfaits.",
  "playBilling.working": "Confirmation de votre achat avec Google Play…",
  "playBilling.pending": "Votre paiement est en attente. Votre eSIM est livrée dès que Google Play le confirme.",
  "playBilling.cancelled": "L’achat n’a pas abouti. Vous n’avez pas été débité.",
  "playBilling.review": "Votre achat est en cours de vérification. Vous recevrez l’eSIM, ou Google Play vous remboursera automatiquement.",
  "playBilling.error": "Nous n’avons pas encore pu confirmer l’achat. Si vous avez été débité, vous recevrez l’eSIM ou Google Play vous remboursera automatiquement sous 3 jours. Contactez l’assistance avec votre numéro de commande Google Play si besoin.",
  "playBilling.recoveredReady": "Nous avons trouvé un achat Google Play qui n’était pas terminé ; il est maintenant confirmé.",
  "playBilling.recoveredOpen": "Ouvrir votre commande",
  // Android app: no card or USDT wording (safety notes, form hints, delivery FAQ).
  "appPlayOnly.dest.faqDeliveryA": "Une fois votre achat confirmé par Google Play, l'eSIM est généralement prête sur votre page de commande en quelques minutes, avec un code QR et les informations d'installation manuelle.",
  "appPlayOnly.contact.formBody": "Dites-nous ce qui s'est passé et incluez votre référence de commande si pertinente. Nous visons à répondre dès que raisonnablement possible ; aucun délai de réponse spécifique n'est promis. N'incluez pas de mots de passe ni de codes à usage unique.",
  "appPlayOnly.contact.securityNote": "Ne partagez jamais de mots de passe ni de codes à usage unique. Nous ne vous les demanderons jamais.",
  "appPlayOnly.legal.privacyContactNote": "N'envoyez pas de mots de passe ni de codes d'authentification dans une demande de confidentialité.",
  "appPlayOnly.privacyRequest.notIncludeBody": "N’incluez pas de mots de passe, de codes d’authentification à usage unique ni d’images de pièces d’identité dans votre demande. Si des documents de vérification s’avèrent nécessaires, nous vous indiquerons ce qui est acceptable et pourquoi.",
  "appPlayOnly.support.lead": "Ouvrez un ticket ou poursuivez une conversation existante. N'incluez pas de mots de passe ni de codes à usage unique.",
  "appPlayOnly.contact.messagePlaceholder": "Décrivez le problème, la page ou la commande concernée, et ce que vous avez déjà essayé. N'incluez pas de mots de passe ni de codes à usage unique.",
  "appPlayOnly.privacyRequest.detailsPlaceholder": "Dites-nous ce dont vous avez besoin. N'incluez pas de mots de passe ni de codes à usage unique.",
  "appPlayOnly.support.messagePlaceholder": "Décrivez le problème et ce que vous avez déjà essayé. N'incluez pas de mots de passe ni de codes à usage unique.",
  // Android app home "Popular destinations" and the search dropdown (website and app).
  "appHome.popularTitle": "Destinations populaires",
  "appHome.fromPrice": "dès {price}",
  "appHome.viewAll": "Voir toutes les destinations",
  "destinationSearch.listLabel": "Destinations correspondantes",
  "destinationSearch.count": "{count} destinations trouvées. Utilisez les flèches haut et bas pour choisir, puis Entrée.",
  "destinationSearch.none": "Aucune destination correspondante",
  "appSimple.tagline": "Internet pour votre téléphone en voyage. Pas besoin de carte SIM.",
  "appSimple.stepsLabel": "Comment ça marche",
  "appSimple.step1": "Choisissez votre pays",
  "appSimple.step2Play": "Payez avec Google Play",
  "appSimple.step2": "Payez dans l'app",
  "appSimple.step3": "Scannez le code QR et connectez-vous",
  "appSimple.searchTitle": "Où allez-vous ?",
  "appSimple.searchPlaceholder": "Tapez un pays",
  "appSimple.compatible": "Mon téléphone est-il compatible ?",
  "appSimple.planLine": "{country} : {data} d'internet pendant {days}",
  "appSimple.planLineDaily": "{country} : {data} d'internet par jour pendant {days}",
  "appSimple.planLineUnlimited": "{country} : internet illimité pendant {days}",
  "appSimple.day1": "1 jour",
  "appSimple.day2": "2 jours",
  "appSimple.daysFew": "{count} jours",
  "appSimple.daysMany": "{count} jours",
};
