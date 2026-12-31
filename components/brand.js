import Link from "next/link";

export function Brand({ href = "/" }) {
  return (
    <Link href={href} className="brand">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path
          fill="none"
          stroke="#ff7043"
          strokeWidth="4.6"
          strokeLinecap="round"
          d="M4 17v6M12 10v20M20 4v32M28 12v16M36 17v6"
        />
      </svg>
      <span>Vetella Voice</span>
    </Link>
  );
}
