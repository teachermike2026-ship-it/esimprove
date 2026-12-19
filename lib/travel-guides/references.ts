import type { ArticleReference } from "@/lib/editorial/types";

/** Sources listed at the end of each travel guide. Every page was opened on 19 December 2026. */
const appleTravel: ArticleReference = { label: "Use eSIM while traveling internationally with your iPhone", publisher: "Apple Support", url: "https://support.apple.com/en-us/118227" };
const appleDualSim: ArticleReference = { label: "Using Dual SIM with an eSIM", publisher: "Apple Support", url: "https://support.apple.com/en-us/109317" };
const pixelEsim: ArticleReference = { label: "Set up a new eSIM", publisher: "Pixel Phone Help (Google)", url: "https://support.google.com/pixelphone/answer/16115470?hl=en" };
const pixelDualSim: ArticleReference = { label: "How to use dual SIMs on your Google Pixel phone", publisher: "Pixel Phone Help (Google)", url: "https://support.google.com/pixelphone/answer/9449293?hl=en" };
const samsungSim: ArticleReference = { label: "SIM cards for your Galaxy phone or tablet", publisher: "Samsung Support", url: "https://www.samsung.com/us/support/answer/ANS10001619/" };
const offlineMaps: ArticleReference = { label: "Download areas and navigate offline in Google Maps", publisher: "Google Maps Help", url: "https://support.google.com/maps/answer/6291838?hl=en" };
const euRoaming: ArticleReference = { label: "Roaming: using a mobile phone in the EU", publisher: "Your Europe (European Union)", url: "https://europa.eu/youreurope/citizens/consumers/internet-telecoms/mobile-roaming-costs/index_en.htm" };
const chinaInternet: ArticleReference = { label: "China travel advice: internet access and blocked services", publisher: "GOV.UK", url: "https://www.gov.uk/foreign-travel-advice/china/safety-and-security" };
const hajjMinistry: ArticleReference = { label: "Ministry of Hajj and Umrah: Nusuk and awareness guides", publisher: "Kingdom of Saudi Arabia", url: "https://www.haj.gov.sa/en" };
const turkeyPhones: ArticleReference = { label: "Mobile phone (IMEI) registration within 120 days", publisher: "Sabancı University, International Relations Office", url: "https://iro.sabanciuniv.edu/en/imei-registration" };
const verizonMap: ArticleReference = { label: "Coverage map", publisher: "Verizon", url: "https://www.verizon.com/coverage-map/" };

export const TRAVEL_GUIDE_REFERENCES: Record<string, ArticleReference[]> = {
  "bali-indonesia-esim-guide": [appleTravel, pixelEsim, offlineMaps],
  "china-esim-google-whatsapp": [chinaInternet, appleTravel, pixelEsim],
  "dubai-uae-esim-guide": [appleTravel, pixelEsim, offlineMaps],
  "egypt-esim-travel-guide": [appleTravel, pixelEsim, offlineMaps],
  "esim-for-umrah-saudi-arabia": [hajjMinistry, appleTravel, pixelEsim],
  "esim-vs-roaming-vs-local-sim": [euRoaming, appleTravel, pixelEsim],
  "morocco-esim-travel-guide": [appleTravel, pixelEsim, offlineMaps],
  "turkey-esim-istanbul-guide": [turkeyPhones, appleTravel, pixelEsim],
  "usa-esim-for-tourists": [verizonMap, appleTravel, offlineMaps],
  "use-esim-and-physical-sim-dual-sim": [appleDualSim, pixelDualSim, samsungSim],
};
