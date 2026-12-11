import { useEffect, useRef, useState } from 'react';
import type { RatingPoint } from '../../online/protocol';

/** Rating line drawn at real pixel size; first point is the 1500 start. */
export function RatingChart({ points, start, lang }: { points: RatingPoint[]; start: number; lang: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const h = 180;
  const pad = { l: 40, r: 12, t: 12, b: 24 };
  const data = [{ at: start, rating: 1500 }, ...points.map((p) => ({ at: p.at, rating: p.rating }))];
  const lo = Math.floor((Math.min(...data.map((d) => d.rating)) - 20) / 50) * 50;
  const hi = Math.ceil((Math.max(...data.map((d) => d.rating)) + 20) / 50) * 50;
  const x = (i: number) => pad.l + (data.length === 1 ? 0 : (i / (data.length - 1)) * (w - pad.l - pad.r));
  const y = (r: number) => pad.t + (1 - (r - lo) / (hi - lo || 1)) * (h - pad.t - pad.b);
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.rating).toFixed(1)}`).join(' ');
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  const fmt = (t: number) => new Date(t).toLocaleDateString(lang, { day: 'numeric', month: 'short' });
  return (
    <div ref={box} className="chart">
      <svg width={w} height={h} role="img" aria-label="rating">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke="#00000014" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="tick">
              {t}
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke="#c98d1c" strokeWidth={2.5} strokeLinejoin="round" />
        {data.map((d, i) => (
          <circle key={i} cx={x(i)} cy={y(d.rating)} r={data.length > 40 ? 0 : 3} fill="#c98d1c" />
        ))}
        {w > 320 && (
          <>
            <text x={pad.l} y={h - 6} className="tick">
              {fmt(data[0].at)}
            </text>
            <text x={w - pad.r} y={h - 6} textAnchor="end" className="tick">
              {fmt(data[data.length - 1].at)}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
