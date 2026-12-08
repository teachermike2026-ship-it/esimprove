import type { MetadataRoute } from "next";
import { siteName } from "@/lib/config";

/**
 * Web app manifest (served at /manifest.webmanifest). It makes the site
 * installable and is the source Bubblewrap reads for the Android app's name,
 * icons, colours and start URL (android/twa-manifest.json mirrors it).
 *
 * Start URL and shortcuts are unprefixed (English canonical URLs). The proxy
 * sends returning visitors who chose another language from "/" to /es, /fr
 * or /ar, so the app opens in the saved language.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${siteName} — eSIM data for travel`,
    short_name: siteName,
    description:
      "Buy prepaid travel eSIM data plans, install them with a QR code and manage your eSIMs.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    lang: "en",
    dir: "auto",
    categories: ["travel", "utilities", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "My eSIMs",
        short_name: "My eSIMs",
        description: "Your orders, QR codes and eSIM status",
        url: "/portal",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Destinations",
        short_name: "Destinations",
        description: "Find an eSIM plan for your trip",
        url: "/destinations",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Phone compatibility",
        short_name: "Compatibility",
        description: "Check whether your phone supports eSIM",
        url: "/compatibility",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Help and support",
        short_name: "Help",
        description: "Contact support",
        url: "/contact",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
