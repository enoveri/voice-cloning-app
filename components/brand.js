import Link from "next/link";
// The Vetella mark, redrawn from the logo so it stays sharp and can take any colour.
const P = [[-88, 37], [-32, 33], [30, 34], [112, 34], [178, 36], [222, 34]];
export function Brand({ href = "/" }) {
  return (
    <Link href={href} className="brand">
      <svg viewBox="-42 -42 84 84" aria-hidden="true"><circle r="7.500" />{P.map(([a, r]) => <path key={a} transform={`rotate(${a})`} d={`M13 -1.700L${r} -6.500A6.500 6.500 0 0 1 ${r} 6.500L13 1.700A1.700 1.700 0 0 1 13 -1.700Z`} />)}</svg>
      <span>Vetella Voice</span>
    </Link>
  );
}
