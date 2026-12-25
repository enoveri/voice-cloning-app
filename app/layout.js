import "@fontsource-variable/onest";
import "@fontsource-variable/gabarito";
import "./globals.css";
const description = "Record your voice once, then turn any script into a voiceover that sounds like you.";
export const metadata = { metadataBase: new URL("https://voice.vetelladata.com"), title: { default: "Vetella Voice: voiceovers in your own voice", template: "%s | Vetella Voice" }, description, openGraph: { title: "Vetella Voice", description, siteName: "Vetella Voice" } };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#2447cc", viewportFit: "cover" };
export default function Layout({ children }) { return <html lang="en"><body>{children}</body></html>; }
