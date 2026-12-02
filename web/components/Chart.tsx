import type { HistoryPoint } from "@/lib/db";

const COLORS = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)"];

/** Server-rendered SVG line chart. Segments break wherever a value was unavailable. */
export function Chart({ series, labels }: { series: Record<string, HistoryPoint[]>; labels: Record<string, string> }) {
  const keys = Object.keys(series).filter((k) => series[k].some((p) => p.v !== null));
  if (keys.length === 0) return <p className="muted">History appears here once a few polls have passed the quality gates.</p>;
  const all = keys.flatMap((k) => series[k]);
  const t0 = Math.min(...all.map((p) => +new Date(p.t)));
  const t1 = Math.max(...all.map((p) => +new Date(p.t)));
  const W = 640, H = 200, P = 28, PL = 52;
  const x = (t: Date) => PL + ((+new Date(t) - t0) / Math.max(t1 - t0, 1)) * (W - PL - P);
  const y = (v: number) => H - P - v * (H - 2 * P);

  const paths = keys.slice(0, 5).map((k, i) => {
    let d = "", pen = false;
    for (const p of series[k]) {
      if (p.v === null) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)} `;
      pen = true;
    }
    return <path key={k} d={d} fill="none" stroke={COLORS[i]} strokeWidth={2} />;
  });

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Probability history">
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={PL} x2={W - P} y1={y(v)} y2={y(v)} className="grid" />
            <text x={4} y={y(v) + 4} className="axis">{v * 100}%</text>
          </g>
        ))}
        {paths}
      </svg>
      <figcaption>
        {keys.slice(0, 5).map((k, i) => (
          <span key={k} className="legend"><i style={{ background: COLORS[i] }} />{labels[k] ?? k}</span>
        ))}
        <span className="muted small" style={{ display: "block" }}>Gaps mark polls where the quote failed the quality gates.</span>
      </figcaption>
    </figure>
  );
}
