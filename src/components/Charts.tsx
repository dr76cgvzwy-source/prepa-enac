import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { formatShort, toDateStr } from '../lib/dates';

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.max(260, Math.floor(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export interface LinePoint {
  t: number;
  y: number;
  hollow?: boolean; // point « externe » (cercle vide)
  note?: string;
}

export interface LineSeries {
  key: string;
  label: string;
  color: string;
  points: LinePoint[];
  connect?: boolean; // relier les points (défaut : oui)
}

interface LineChartProps {
  series: LineSeries[];
  yMin: number;
  yMax: number;
  yTicks?: number[];
  refLine?: { y: number; label: string };
  height?: number;
  formatY?: (n: number) => string;
  ariaLabel: string;
  legendExtra?: ReactNode;
}

/** Courbe dans le temps, avec ligne d'objectif, info-bulle au survol et tableau des données. */
export function LineChart({ series, yMin, yMax, yTicks, refLine, height = 240, formatY = String, ariaLabel, legendExtra }: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap((s) => s.points);
  const m = { l: 44, r: 16, t: 14, b: 26 };
  const W = width;
  const H = height;
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  let tMin = Math.min(...all.map((p) => p.t));
  let tMax = Math.max(...all.map((p) => p.t));
  if (!all.length) {
    tMin = Date.now() - 7 * 86400000;
    tMax = Date.now();
  }
  if (tMax - tMin < 2 * 86400000) {
    tMin -= 86400000;
    tMax += 86400000;
  }
  const x = (t: number) => m.l + ((t - tMin) / (tMax - tMin)) * iw;
  const y = (v: number) => m.t + ih - ((v - yMin) / (yMax - yMin)) * ih;
  const ticks = yTicks ?? [yMin, (yMin + yMax) / 2, yMax];
  // graduations : une par jour (à midi) si la période est courte, sinon réparties ; jamais deux fois la même date
  const nMax = Math.max(2, Math.min(7, Math.floor(iw / 80)));
  const DAY = 86400000;
  const firstNoon = new Date(tMin);
  firstNoon.setHours(12, 0, 0, 0);
  if (firstNoon.getTime() < tMin) firstNoon.setDate(firstNoon.getDate() + 1);
  const nDays = Math.floor((tMax - firstNoon.getTime()) / DAY) + 1;
  const step = Math.max(1, Math.ceil(nDays / nMax));
  const xTicks: number[] = [];
  for (let d = 0; d < nDays; d += step) {
    const t = new Date(firstNoon);
    t.setDate(t.getDate() + d);
    if (t.getTime() <= tMax) xTicks.push(t.getTime());
  }
  const times = [...new Set(all.map((p) => p.t))].sort((a, b) => a - b);

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!times.length) return;
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = times[0];
    for (const t of times) if (Math.abs(x(t) - px) < Math.abs(x(best) - px)) best = t;
    setHover(best);
  };

  const hoverPts = hover === null ? [] : series.flatMap((s) => s.points.filter((p) => p.t === hover).map((p) => ({ s, p })));

  return (
    <div className="chart" ref={ref}>
      <svg width={W} height={H} role="img" aria-label={ariaLabel} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <g className="axis">
          {ticks.map((t) => (
            <g key={t}>
              <line className="gridline" x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} />
              <text x={m.l - 6} y={y(t) + 4} textAnchor="end">{formatY(t)}</text>
            </g>
          ))}
          {xTicks.map((t, i) => (
            <text key={i} x={x(t)} y={H - 6} textAnchor={x(t) - 28 < m.l - 20 ? 'start' : x(t) + 28 > W ? 'end' : 'middle'}>
              {formatShort(toDateStr(new Date(t)))}
            </text>
          ))}
        </g>
        {refLine && refLine.y >= yMin && refLine.y <= yMax && (
          <g>
            <line className="refline" x1={m.l} x2={W - m.r} y1={y(refLine.y)} y2={y(refLine.y)} />
            <text className="reflabel" x={W - m.r} y={y(refLine.y) - 5} textAnchor="end">{refLine.label}</text>
          </g>
        )}
        {hover !== null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + ih} />}
        {series.map((s) => {
          const pts = [...s.points].sort((a, b) => a.t - b.t);
          const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
          return (
            <g key={s.key}>
              {s.connect !== false && pts.length > 1 && <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
              {pts.map((p, i) => (
                <circle key={i} cx={x(p.t)} cy={y(p.y)} r={p.t === hover ? 6 : 4.5}
                  fill={p.hollow ? 'var(--surface)' : s.color} stroke={p.hollow ? s.color : 'var(--surface)'} strokeWidth={2} />
              ))}
            </g>
          );
        })}
      </svg>
      {hover !== null && hoverPts.length > 0 && (
        <div className="tooltip" style={{ left: Math.min(Math.max(x(hover) - 80, 0), W - 180), top: 4 }}>
          <div className="small muted">{formatShort(toDateStr(new Date(hover)))}{hoverPts[0].p.note ? ` · ${hoverPts[0].p.note}` : ''}</div>
          {hoverPts.map(({ s, p }, i) => (
            <div className="t-row" key={i}>
              <span className="row" style={{ gap: 6 }}><span className="key-dot" style={{ background: s.color }} />{s.label}</span>
              <b>{formatY(p.y)}</b>
            </div>
          ))}
        </div>
      )}
      {(series.length > 1 || legendExtra) && (
        <div className="legend">
          {series.length > 1 && series.map((s) => (
            <span key={s.key}><span className="key-line" style={{ background: s.color }} />{s.label}</span>
          ))}
          {legendExtra}
        </div>
      )}
      <details>
        <summary>Voir les données sous forme de tableau</summary>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Détail</th>{series.map((s) => <th key={s.key} className="num">{s.label}</th>)}</tr></thead>
            <tbody>
              {times.map((t) => {
                const note = series.flatMap((s) => s.points).find((p) => p.t === t)?.note;
                return (
                  <tr key={t}>
                    <td>{formatShort(toDateStr(new Date(t)))}</td>
                    <td>{note ?? ''}</td>
                    {series.map((s) => {
                      const p = s.points.find((q) => q.t === t);
                      return <td key={s.key} className="num">{p ? formatY(p.y) : '—'}</td>;
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export interface BarItem {
  label: string;
  value: number; // 0..100
  text: string; // ce qui est affiché au bout
  detail?: string; // info-bulle
  status?: ReactNode;
}

/** Barres horizontales (taux de réussite), avec repère d'objectif optionnel. */
export function BarList({ items, target, color = 'var(--series-1)' }: { items: BarItem[]; target?: number; color?: string }) {
  return (
    <div className="bars">
      {items.map((it) => (
        <div className="bar-row" key={it.label} title={it.detail}>
          <span>{it.label} {it.status}</span>
          <div className="bar-track">
            {it.value > 0 && <div className="bar-fill" style={{ width: `${Math.min(100, it.value)}%`, background: color }} />}
            {target !== undefined && <div className="bar-target" style={{ left: `${target}%` }} title={`Objectif ${target} %`} />}
          </div>
          <span className="v">{it.text}</span>
        </div>
      ))}
    </div>
  );
}
