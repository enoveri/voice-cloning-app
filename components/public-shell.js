import Link from "next/link";
import { Brand } from "./brand";
import { CONTACT } from "@/lib/config";
export function PublicHeader({ dark }) {
  return (
    <header className={dark ? "top on-blue" : "top"}>
      <Brand />
      <nav aria-label="Main"><Link href="/#how">How it works</Link><Link href="/#studio">Production studio</Link><Link href="/#consent">Consent</Link><Link href="/#plans">Plans</Link></nav>
      <div className="top-actions"><Link href="/sign-in" className="quiet">Sign in</Link><Link href="/sign-in?new=1" className={dark ? "btn lime small" : "btn small"}>Start free</Link></div>
    </header>
  );
}
export function PublicFooter() {
  return (
    <footer className="foot">
      <div><Brand /><p>Made in Kampala by Vetella AI Data Services.</p></div>
      <nav aria-label="Footer"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><a href={CONTACT}>Report misuse</a><a href="https://vetelladata.com">vetelladata.com</a></nav>
    </footer>
  );
}
