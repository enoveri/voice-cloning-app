import Link from "next/link";
// The sound wave from the app, on the same tile as the app icon (app/icon.svg).
export function Brand({ href = "/" }) {
  return (
    <Link href={href} className="brand">
      <svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="9" /><path transform="translate(5.6 5.6) scale(1.2)" d="M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4" /></svg>
      <span>Vetella Voice</span>
    </Link>
  );
}
