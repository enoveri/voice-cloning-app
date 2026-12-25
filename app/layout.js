import "./globals.css";
export const metadata = { title: "Vetella Voice Cloning", description: "Internal voice cloning tool", robots: { index: false, follow: false } };
export const viewport = { width: "device-width", initialScale: 1 };
export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
