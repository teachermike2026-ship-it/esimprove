import type { enAndroid } from "../en-android";

export const android: Record<keyof typeof enAndroid, string> = {
  "deleteAccount.metaTitle": "Eliminar tu cuenta de Esimprove",
  "deleteAccount.metaDescription":
    "Cómo eliminar tu cuenta de Esimprove y tus datos personales, qué se elimina, qué debemos conservar y durante cuánto tiempo.",
  "deleteAccount.eyebrow": "Eliminación de cuenta",
  "deleteAccount.heading": "Eliminar tu cuenta de Esimprove",
  "deleteAccount.lead":
    "Puedes pedirnos en cualquier momento que eliminemos tu cuenta de Esimprove y los datos personales vinculados a ella. Esto se aplica al sitio web de Esimprove y a la app de Android de Esimprove, que usan la misma cuenta.",
  "deleteAccount.stepsTitle": "Cómo solicitar la eliminación",
  "deleteAccount.step1": "Abre el formulario de solicitud de eliminación (botón de abajo).",
  "deleteAccount.step2":
    "Introduce el correo electrónico de tu cuenta de Esimprove. El tipo de solicitud «Eliminar mi cuenta o mis datos personales» ya está seleccionado.",
  "deleteAccount.step3":
    "Envía la solicitud y guarda el número de referencia. Si has iniciado sesión con el mismo correo, la solicitud se verifica al instante; si no, verificamos tu identidad antes de eliminar nada.",
  "deleteAccount.step4":
    "Completamos la solicitud y puedes consultar su estado en la misma página con tu referencia y tu correo.",
  "deleteAccount.ctaSignedIn": "Solicitar la eliminación de mi cuenta",
  "deleteAccount.ctaSignIn": "Iniciar sesión primero (verificación más rápida)",
  "deleteAccount.ctaForm": "Abrir el formulario de eliminación",
  "deleteAccount.emailOption":
    "También puedes escribir a {email} desde la dirección de tu cuenta con el asunto «Eliminar mi cuenta».",
  "deleteAccount.deletedTitle": "Qué eliminamos",
  "deleteAccount.deleted1": "El nombre y el correo de la cuenta (sustituidos por un valor anónimo)",
  "deleteAccount.deleted2": "Tu contraseña y el inicio de sesión en dos pasos; se cierra tu sesión en todos los dispositivos",
  "deleteAccount.deleted3": "Los enlaces de restablecimiento, las notificaciones de la cuenta y las preferencias de consentimiento guardadas",
  "deleteAccount.deleted4": "Los correos de marketing y novedades se desactivan y se cancela tu suscripción",
  "deleteAccount.keptTitle": "Qué conservamos y por qué",
  "deleteAccount.kept1":
    "Pedidos, pagos, reembolsos y facturas, durante el tiempo que exija la ley fiscal y contable y mientras sea posible una disputa.",
  "deleteAccount.kept2":
    "Los datos de las eSIM mientras se conserve el pedido correspondiente, para poder gestionar reembolsos y soporte.",
  "deleteAccount.kept3": "Los registros de seguridad y auditoría de la propia eliminación.",
  "deleteAccount.kept4":
    "Los pagos en USDT quedan registrados en una blockchain pública que nadie, ni nosotros, puede borrar.",
  "deleteAccount.timingTitle": "Cuánto tarda",
  "deleteAccount.timingBody":
    "Respondemos en el plazo de un mes, o antes si la ley de tu país lo exige. Consulta la política de privacidad para más detalles.",
  "deleteAccount.beforeTitle": "Antes de eliminar",
  "deleteAccount.beforeBody":
    "Eliminar tu cuenta no quita una eSIM instalada en tu teléfono ni cancela un plan activo. Guarda antes los códigos QR o datos de activación que aún necesites. Los reembolsos siguen la política de reembolsos, de forma independiente a la eliminación.",
  "deleteAccount.privacyLink": "Política de privacidad",
  "deleteAccount.refundLink": "Política de reembolsos",

  "profile.deleteTitle": "Eliminar mi cuenta",
  "profile.deleteBody":
    "Solicita la eliminación de tu cuenta y tus datos personales. Se conservan los pedidos y facturas que la ley nos obliga a guardar.",
  "profile.deleteCta": "Eliminar mi cuenta",
  "profile.deleteInfo": "Qué se elimina",

  "activation.smdpLabel": "Dirección SM-DP+",
  "activation.codeLabel": "Código de activación",
  "activation.copySmdp": "Copiar dirección SM-DP+",
  "activation.copyCode": "Copiar código de activación",
  "activation.samePhoneNote":
    "¿Instalas en este teléfono? No puedes escanear un código en tu propia pantalla: elige «Introducir datos manualmente» en los ajustes de eSIM y pega estos valores.",

  "appPurchase.title": "Las compras no están disponibles en la app",
  "appPurchase.body":
    "Puedes usar la app para ver tus eSIM, códigos QR y pedidos. Los planes no se pueden comprar dentro de la app.",
  "appPurchase.portalCta": "Ir a Mis eSIM",
  "appPurchase.methodTitle": "Este método de pago no está disponible en la app",
  "appPurchase.methodBody":
    "Puedes usar la app para ver tus eSIM, códigos QR y pedidos. Este método de pago no se puede usar dentro de la app.",

  "appHub.findOrder": "Buscar un pedido",

  // Neutral wording inside the Android app (components/app-text.tsx).
  "appText.faq.a3": "Empieza por tu destino, luego compara cantidad de datos, validez, cobertura y precio. Una escapada corta suele necesitar menos datos que un viaje más largo con uso de punto de acceso. Revisa los detalles del plan para asegurar que encaja en tu viaje.",
  "appText.faq.a5": "Las reglas de validez varían según el proveedor y el producto. Algunos planes comienzan cuando la eSIM se conecta por primera vez a una red; otros comienzan antes. La regla exacta de cada plan se muestra con los detalles del plan en la página del plan.",
  "appText.faq.a6": "El soporte de punto de acceso depende del plan y la red específicos. Revisa las capacidades del plan en la página del plan. Un plan que permite punto de acceso en una red puede estar restringido en otra.",
  "appText.faq.a10": "La elegibilidad de reembolso depende de si la eSIM ha sido instalada o usada y de nuestros términos publicados. Los términos de servicio y la política de reembolsos ofrecen los detalles.",
  "appText.dest.faqPriceA": "ESIMPROVE tiene {count} planes eSIM prepago para {country}, desde {price} por {cheapest}.",
  "appText.dest.faqActivationWindow": "Los planes sin usar deben activarse en los {days} días siguientes a la fecha del pedido.",
  "appText.dest.faqDeviceA": "Su teléfono debe admitir eSIM y estar libre. Consulte la guía de compatibilidad antes de configurar una eSIM. Si su dispositivo resulta incompatible antes de instalar la eSIM, le reembolsamos íntegramente.",
  "appText.plan.faqActivationQ": "¿Cómo activo esta eSIM?",
  "appText.plan.faqActivationA": "Escanea el código QR en la configuración de tu dispositivo o introduce el código de activación manualmente. Los datos de la eSIM aparecen en tu cuenta, en Mis eSIM. El plan es solo de datos — no incluye llamadas ni SMS.",
  "appText.catalog.coverageNote": "La cobertura, calidad de red y límites de uso justo los establece el proveedor para cada plan. Revisa los detalles del plan antes de configurar una eSIM.",
  "appText.catalog.installIncluded": "Un código QR y código de activación manual, visibles en tu cuenta, en Mis eSIM.",
  "appText.catalog.activateWithin": "Activar en los {days} días siguientes a la fecha del pedido",
  "appText.oauth.error.unavailable": "Esa opción de inicio de sesión no está disponible ahora. Usa tu correo y contraseña.",
  "appText.oauth.error.failed": "No pudimos completar el inicio de sesión. Inténtalo de nuevo.",
  "appText.about.howBody": "Explora destinos, compara planes e instala tu eSIM cuando esté lista — desde la primera búsqueda hasta estar conectado en unos pasos claros.",
  "appText.consent.necessaryBody": "Requerido para seguridad, inicio de sesión, ajustes guardados del sitio y preferencias de consentimiento. No se pueden desactivar.",
  "appText.compatibility.unlockedBody": "El bloqueo de operador puede impedir que funcione la eSIM de otro proveedor. Confirma que el dispositivo está desbloqueado antes de configurar una eSIM.",
  "appText.compatibility.illustrativeNote": "Las familias de dispositivos mostradas son solo ejemplos ilustrativos. Verifica la compatibilidad con eSIM directamente con el fabricante antes de configurar una eSIM.",
  "appText.compatibility.verifyTitle": "Antes de instalar, confirma la compatibilidad con eSIM con el fabricante y comprueba que el dispositivo no esté bloqueado por el operador.",

  // Google Play purchases in the Android app (ANDROID_APP_PURCHASE_MODE=play_billing).
  "appPurchase.playTitle": "Elige un plan",
  "appPurchase.playBody": "En la app, cada plan se compra en su propia página con Google Play.",
  "appPurchase.playCta": "Ver planes",
  "playBilling.priceLabel": "Precio en Google Play",
  "playBilling.buy": "Comprar con Google Play",
  "playBilling.loading": "Cargando el precio de Google Play…",
  "playBilling.unavailable": "Este plan no se puede comprar en la app en este dispositivo ahora mismo.",
  "appCatalogue.notInApp": "Este plan aún no está disponible en la app.",
  "appCatalogue.home.lead": "Compara planes de eSIM de viaje por destino. Datos, validez y cobertura claros — sin SIM física, sin adivinar el roaming.",
  "appCatalogue.home.globalBody": "Explora destinos y regiones, con datos, validez y cobertura de cada plan.",
  "appCatalogue.dest.regionalLine": "{count} planes",
  "appCatalogue.regions.lead": "Explora las regiones, encuentra la que encaja con tu viaje y compara planes.",
  "playBilling.working": "Confirmando tu compra con Google Play…",
  "playBilling.pending": "Tu pago está pendiente. Tu eSIM se entrega en cuanto Google Play lo confirme.",
  "playBilling.cancelled": "La compra no se completó. No se te ha cobrado.",
  "playBilling.review": "Estamos revisando tu compra. Recibirás la eSIM o Google Play te reembolsará automáticamente.",
  "playBilling.error": "Aún no pudimos confirmar la compra. Si se te cobró, recibirás la eSIM o Google Play te reembolsará automáticamente en 3 días. Contacta con soporte con tu número de pedido de Google Play si necesitas ayuda.",
  "playBilling.recoveredReady": "Encontramos una compra de Google Play que no había terminado y ya está confirmada.",
  "playBilling.recoveredOpen": "Abrir tu pedido",
  // Android app: no card or USDT wording (safety notes, form hints, delivery FAQ).
  "appPlayOnly.dest.faqDeliveryA": "Una vez que Google Play confirma su compra, la eSIM suele estar lista en la página de su pedido en pocos minutos, con un código QR y los datos de instalación manual.",
  "appPlayOnly.contact.formBody": "Cuéntanos qué pasó e incluye tu referencia de pedido cuando sea relevante. Pretendemos responder tan pronto como sea razonablemente posible; no se promete ningún tiempo de respuesta específico. No incluyas contraseñas ni códigos de un solo uso.",
  "appPlayOnly.contact.securityNote": "Nunca compartas contraseñas ni códigos de un solo uso. Nunca te los pediremos.",
  "appPlayOnly.legal.privacyContactNote": "No envíes contraseñas ni códigos de autenticación en una solicitud de privacidad.",
  "appPlayOnly.privacyRequest.notIncludeBody": "No incluyas contraseñas, códigos de autenticación de un solo uso ni imágenes de documentos de identidad en tu solicitud. Si alguna vez se necesitan documentos de verificación, te indicaremos qué es aceptable y por qué.",
  "appPlayOnly.support.lead": "Abre un ticket o continúa una conversación existente. No incluyas contraseñas ni códigos de un solo uso.",
  "appPlayOnly.contact.messagePlaceholder": "Describe el problema, la página o el pedido involucrado, y qué has intentado ya. No incluyas contraseñas ni códigos de un solo uso.",
  "appPlayOnly.privacyRequest.detailsPlaceholder": "Dinos qué necesitas. No incluyas contraseñas ni códigos de un solo uso.",
  "appPlayOnly.support.messagePlaceholder": "Describe el problema y qué has intentado ya. No incluyas contraseñas ni códigos de un solo uso.",
  // Android app home "Popular destinations" and the search dropdown (website and app).
  "appHome.popularTitle": "Destinos populares",
  "appHome.fromPrice": "desde {price}",
  "appHome.viewAll": "Ver todos los destinos",
  "destinationSearch.listLabel": "Destinos que coinciden",
  "destinationSearch.count": "{count} destinos encontrados. Usa las flechas arriba y abajo para elegir y pulsa Intro.",
  "destinationSearch.none": "Ningún destino coincide",
  "appSimple.tagline": "Internet para tu teléfono cuando viajas. Sin tarjeta SIM.",
  "appSimple.stepsLabel": "Cómo funciona",
  "appSimple.step1": "Elige tu país",
  "appSimple.step2Play": "Paga con Google Play",
  "appSimple.step2": "Paga en la app",
  "appSimple.step3": "Escanea el código QR y conéctate",
  "appSimple.searchTitle": "¿Adónde vas?",
  "appSimple.searchPlaceholder": "Escribe un país",
  "appSimple.compatible": "¿Mi teléfono es compatible?",
  "appSimple.planLine": "{data} de internet en {country} durante {days}",
  "appSimple.planLineDaily": "{data} de internet al día en {country} durante {days}",
  "appSimple.planLineUnlimited": "Internet ilimitado en {country} durante {days}",
  "appSimple.day1": "1 día",
  "appSimple.day2": "2 días",
  "appSimple.daysFew": "{count} días",
  "appSimple.daysMany": "{count} días",
};
