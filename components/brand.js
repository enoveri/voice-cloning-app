import Link from "next/link";
// The app's round sound burst on the app icon's tile, with half the bars so it stays clear when small.
const BARS = [0.74, 0.42, 0.06, 0.67, 0.61, 0.09, 0.45, 0.64, 0.33, 0.3, 0.46, 0.57, 0.36, 0.21, 0.64, 0.55];
const bar = (l) => { const r = 46 + 58 * l, w = 5 + 4.5 * l; return `M34 -2.6L${r} ${-w}A${w} ${w} 0 0 1 ${r} ${w}L34 2.6A2.6 2.6 0 0 1 34 -2.6Z`; };
export function Brand({ href = "/" }) {
  return (
    <Link href={href} className="brand">
      <svg viewBox="-116 -116 232 232" aria-hidden="true"><rect x="-116" y="-116" width="232" height="232" rx="52" />{BARS.map((l, i) => <path key={i} transform={`rotate(${i * 22.5 - 90})`} d={bar(l)} />)}<circle r="19" /></svg>
      <span>Vetella Voice</span>
    </Link>
  );
}
