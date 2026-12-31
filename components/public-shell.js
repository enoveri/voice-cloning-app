import SiteMenu from "./site-menu";
import { Arrow } from "./icons";
import Link from "next/link";
import { Brand } from "./brand";
import { CONTACT } from "@/lib/config";
export function PublicHeader({ dark }) {
  return (
    <header className={dark ? "top on-blue" : "top"}>
      <Brand />
      <SiteMenu />
      <div className="top-actions">
        <Link href="/sign-in" className="quiet">
          Sign in
        </Link>
        <Link href="/sign-in?new=1" className="btn small">
          Get started <Arrow />
        </Link>
      </div>
    </header>
  );
}
export function PublicFooter() {
  return (
    <footer className="foot">
      <div>
        <Brand />
        <p>Made in Kampala by Vetella AI Data Services.</p>
      </div>
      <nav aria-label="Footer">
        <Link href="/business">Business</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/#consent">Consent</Link>
        <a href="/speech/credits.txt">Model credits</a>
        <a href={CONTACT}>Report misuse</a>
        <a href="https://vetelladata.com">vetelladata.com</a>
      </nav>
    </footer>
  );
}
