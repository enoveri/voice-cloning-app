import "@fontsource-variable/onest";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./globals.css";
import "./identity.css";
import { ServiceWorker } from "@/components/install";
const description = "Create consent-based voiceovers, multilingual narration and multi-scene audio productions with your own voice.";
export const metadata = { metadataBase: new URL("https://voice.vetelladata.com"), title: { default: "Vetella Voice: AI voice and production studio", template: "%s | Vetella Voice" }, description, appleWebApp: { capable: true, title: "Vetella Voice", statusBarStyle: "default" }, icons: { icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icons/burst-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/burst-apple.png" }, openGraph: { title: "Vetella Voice", description, siteName: "Vetella Voice", type: "website", images: [{ url: "/icons/burst-share.png", width: 1200, height: 630, alt: "Vetella Voice: AI voice and production studio" }] }, twitter: { card: "summary_large_image" } };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#101010", viewportFit: "cover" };
export default function Layout({ children }) { return <html lang="en"><body>{children}<ServiceWorker /></body></html>; }
