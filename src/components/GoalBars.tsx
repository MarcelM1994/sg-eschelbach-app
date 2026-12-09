import { useId, useState } from 'react';
import { INTERVALS, fmt, pct, sum } from '../lib/goals';

export const GOAL_COLORS = { for: '#3fa66a', against: '#e06666' };

export interface BarSeries {
  label: string;
  for: number[];
  against: number[];
  /** schraffiert (Vergleichsteam) */
  hatched?: boolean;
}
export interface Highlight { i: number; color: string; label: string }

/**
 * Gruppierte Balken pro 15-Minuten-Abschnitt (Tore grün, Gegentore rot).
 * Mit zwei Reihen: Reihe 1 voll, Reihe 2 schraffiert. Antippen eines Abschnitts zeigt die Werte.
 */
export function GoalBars({
  series, ymax, step, height = 220, small = false, avg = false, highlights = [], interactive = true,
}: {
  series: BarSeries[];
  ymax: number;
  step: number;
  height?: number;
  small?: boolean;
  avg?: boolean;
  highlights?: Highlight[];
  interactive?: boolean;
}) {
  const pid = useId().replace(/:/g, '');
  const [sel, setSel] = useState<number | null>(null);
  const W = 360, H = height;
  const m = { t: highlights.length ? 22 : 12, r: 4, b: 20, l: small ? 20 : 26 };
  const fs = small ? 9 : 10;
  const plotW = W - m.l - m.r, plotH = H - m.t - m.b;
  const gw = plotW / 6, pad = gw * 0.12;
  const keys: ['for' | 'against', number][] = series.flatMap((_, s) => [['for', s], ['against', s]] as ['for' | 'against', number][]);
  // Reihenfolge: Tore A, Tore B, Gegentore A, Gegentore B
  keys.sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] === 'for' ? -1 : 1));
  const bw = (gw - 2 * pad) / keys.length;
  const y = (v: number) => m.t + plotH - (v / ymax) * plotH;
  const ticks: number[] = [];
  for (let v = 0; v <= ymax + 1e-9; v += step) ticks.push(v);
  const label = (v: number) => (v > 0 ? fmt(v) : '');

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full select-none" role="img"
        aria-label={`Tore und Gegentore nach Spielminute: ${series.map((s) => s.label).join(' gegen ')}`}>
        <defs>
          {(['for', 'against'] as const).map((k) => (
            <pattern key={k} id={`${pid}-${k}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill={GOAL_COLORS[k]} opacity="0.25" />
              <rect width="2" height="5" fill={GOAL_COLORS[k]} />
            </pattern>
          ))}
        </defs>
        {highlights.map((h) => (
          <g key={h.label + h.i}>
            <rect x={m.l + h.i * gw + 1} y={m.t - 16} width={gw - 2} height={plotH + 16} rx="4" fill={h.color} opacity="0.13" />
            <text x={h.i === 5 ? W - m.r - 2 : h.i === 0 ? m.l + 2 : m.l + h.i * gw + gw / 2} y={m.t - 5}
              textAnchor={h.i === 5 ? 'end' : h.i === 0 ? 'start' : 'middle'} fontSize="9" fontWeight="700" fill={h.color}>{h.label}</text>
          </g>
        ))}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" />
            <text x={m.l - 4} y={y(t) + 3} textAnchor="end" fontSize={fs} fill="#64748b">{fmt(t)}</text>
          </g>
        ))}
        {INTERVALS.map((iv, i) => (
          <g key={iv} transform={`translate(${m.l + i * gw},0)`}>
            {sel === i && <rect x={1} y={m.t} width={gw - 2} height={plotH} fill="#0f172a" opacity="0.05" rx="3" />}
            {keys.map(([k, s], j) => {
              const v = series[s][k][i];
              const x = pad + j * bw;
              const hatched = series[s].hatched;
              return (
                <g key={`${k}${s}`}>
                  <rect x={x + 0.5} width={Math.max(1, bw - 1)} y={y(v)} height={Math.max(0, y(0) - y(v))} rx="1.5"
                    fill={hatched ? `url(#${pid}-${k})` : GOAL_COLORS[k]} stroke={hatched ? GOAL_COLORS[k] : 'none'} strokeWidth={hatched ? 1 : 0} />
                  {!small || keys.length <= 2 ? (
                    <text x={x + bw / 2} y={y(v) - 2.5} textAnchor="middle" fontSize={avg || keys.length > 2 ? fs - 2 : fs} fill="#0f172a">{label(v)}</text>
                  ) : null}
                </g>
              );
            })}
            <text x={gw / 2} y={H - 6} textAnchor="middle" fontSize={fs} fill="#64748b">{iv}</text>
            {interactive && (
              <rect x={0} y={m.t - 16} width={gw} height={plotH + 16 + m.b} fill="transparent" className="cursor-pointer"
                onClick={() => setSel(sel === i ? null : i)} />
            )}
          </g>
        ))}
      </svg>
      {interactive && (
        <p className="mt-1 min-h-[2.5em] text-xs text-slate-600">
          {sel == null ? (
            <span className="text-slate-400">Abschnitt antippen für Details.</span>
          ) : (
            <>
              <b>Minute {INTERVALS[sel]}:</b>{' '}
              {series.map((s, k) => (
                <span key={s.label}>
                  {k > 0 && ' · '}
                  {series.length > 1 && <>{s.label} </>}
                  {fmt(s.for[sel])} Tore ({pct(s.for[sel], sum(s.for))} %), {fmt(s.against[sel])} Gegentore ({pct(s.against[sel], sum(s.against))} %)
                </span>
              ))}
              {avg && ', Ø pro Spiel'}
            </>
          )}
        </p>
      )}
    </div>
  );
}

/** Gemeinsame Skala für mehrere Reihen */
export function scaleOf(values: number[][], avg: boolean): { ymax: number; step: number } {
  const mx = Math.max(1e-9, ...values.flat());
  if (!avg) {
    const step = mx <= 5 ? 1 : mx <= 12 ? 2 : 5;
    return { ymax: Math.max(step * 2, Math.ceil(mx / step) * step), step };
  }
  const step = mx <= 0.6 ? 0.1 : mx <= 1.2 ? 0.25 : mx <= 2.5 ? 0.5 : 1;
  return { ymax: Math.max(step * 2, Math.ceil(mx / step) * step), step };
}

export function GoalLegend({ a, b }: { a?: string; b?: string }) {
  const Dot = ({ bg }: { bg: string }) => <i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: bg }} />;
  return (
    <div className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      <span><Dot bg={GOAL_COLORS.for} />Tore</span>
      <span><Dot bg={GOAL_COLORS.against} />Gegentore</span>
      {a && b && (
        <>
          <span><Dot bg="#334155" />voll: {a}</span>
          <span><Dot bg="repeating-linear-gradient(45deg,#334155 0 2px,transparent 2px 4px)" />schraffiert: {b}</span>
        </>
      )}
    </div>
  );
}
