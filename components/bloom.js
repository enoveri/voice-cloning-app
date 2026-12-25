import { PETALS } from "@/lib/config";

// A tapered petal like the ones in the Vetella mark: narrow at the centre, round at the tip.
export function petal(level) {
  const r0 = 30, r1 = 40 + 52 * level, n = 1.2, w = 1.8 + 2.6 * level;
  return `M${r0} ${-n}L${r1} ${-w}A${w} ${w} 0 0 1 ${r1} ${w}L${r0} ${n}A${n} ${n} 0 0 1 ${r0} ${-n}Z`;
}
export const REST = Array.from({ length: PETALS }, (_, i) => 0.42 + 0.3 * Math.sin(i * 1.7) * Math.cos(i * 0.6) + 0.22 * Math.sin(i * 0.9 + 1));

export function Bloom({ values, svgRef, className = "", label, children }) {
  const v = values?.length ? values : REST;
  return (
    <span className={`bloom ${className}`}>
      <svg ref={svgRef} viewBox="-100 -100 200 200" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        {v.map((x, i) => <path key={i} d={petal(Math.max(0, Math.min(1, x)))} transform={`rotate(${(i * 360) / v.length - 90})`} />)}
        {!children && <circle r="15" />}
      </svg>
      {children && <span className="bloom-core">{children}</span>}
    </span>
  );
}
