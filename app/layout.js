import "@fontsource-variable/onest";
import "@fontsource-variable/gabarito";
import "./globals.css";
import { ServiceWorker } from "@/components/install";
const description = "Record your voice once, then turn any script into a voiceover that sounds like you.";
export const metadata = { metadataBase: new URL("https://voice.vetelladata.com"), title: { default: "Vetella Voice: voiceovers in your own voice", template: "%s | Vetella Voice" }, description, appleWebApp: { capable: true, title: "Vetella Voice", statusBarStyle: "default" }, icons: { icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icons/burst-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/burst-apple.png" }, openGraph: { title: "Vetella Voice", description, siteName: "Vetella Voice", type: "website", images: [{ url: "/icons/burst-share.png", width: 1200, height: 630, alt: "Vetella Voice: voiceovers in your own voice" }] }, twitter: { card: "summary_large_image" } };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#2447cc", viewportFit: "cover" };
export default function Layout({ children }) { return <html lang="en"><body>{children}<ServiceWorker /></body></html>; }
