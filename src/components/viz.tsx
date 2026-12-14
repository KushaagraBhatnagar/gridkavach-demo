import type { Budget } from '../engine/model'
import { availableBudget, mw, r2 } from '../engine/model'
import type { Evidence } from '../engine/scenarios'
import { Label, cx } from './ui'

export const VAR_TIPS = {
  L: 'Approved safe change limit of this node, in MW',
  A: 'Impact proven by independent grid evidence',
  U: 'Authorised impact not yet proven by meters',
  w: 'Penalty weight on unproven impact (1.5), because output can change before the next meter reading',
} as const

/** Colour swatch used for a formula variable everywhere: formula, bar and cards. */
export function VarSwatch({ v }: { v: 'A' | 'wU' | 'avail' }) {
  return (
    <span
      aria-hidden
      className={cx(
        'mr-1 inline-block h-2.5 w-3 rounded-[2px] align-middle',
        v === 'A' && 'bg-ink',
        v === 'wU' && 'hatch border border-ink/40',
        v === 'avail' && 'border border-ink/40 bg-white',
      )}
    />
  )
}

/** L split into proven impact A, weighted reservation w·U, and remaining capacity. */
export function BudgetBar({ budget, compact = false, label }: { budget: Budget; compact?: boolean; label?: string }) {
  const { L, A, U, w } = budget
  const wu = w * U
  const avail = availableBudget(budget)
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / L) * 100))}%`
  return (
    <div>
      <div
        className="relative h-8 overflow-hidden rounded border border-ink/25 bg-white"
        role="img"
        aria-label={`${label ?? 'Budget'}: limit ${mw(L)}, proven ${mw(A)}, weighted reservation ${mw(wu)}, remaining ${mw(avail)}`}
      >
        <div className="absolute inset-y-0 left-0 bg-ink transition-[width] duration-300 ease-out" style={{ width: pct(A) }} />
        <div
          className="hatch absolute inset-y-0 border-l border-white transition-[left,width] duration-300 ease-out"
          style={{ left: pct(A), width: pct(Math.min(wu, L - A)) }}
        />
        {avail < 0 && <div className="absolute inset-0 bg-signal/80" />}
        <div className="absolute inset-y-0 right-0 w-1 bg-ink" aria-hidden />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[11px] text-ink/55" aria-hidden>
        <span>0</span>
        <span>L = {r2(L).toFixed(2)} MW</span>
      </div>
      {!compact && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-ink/75">
          <span><VarSwatch v="A" />Proven impact A {mw(A)}</span>
          <span><VarSwatch v="wU" />Weighted reservation w·U {mw(wu)}</span>
          <span><VarSwatch v="avail" />Remaining capacity {mw(avail)}</span>
        </div>
      )}
      <div className="mt-2 font-mono text-[13px] text-ink/85">
        Available = <Tip t="L" d={VAR_TIPS.L} /> − <Tip t="A" d={VAR_TIPS.A} /> − <Tip t="w" d={VAR_TIPS.w} /> × <Tip t="U" d={VAR_TIPS.U} /> ={' '}
        {r2(L).toFixed(2)} − {r2(A).toFixed(2)} − {w} × {r2(U).toFixed(2)} ={' '}
        <span className={cx('font-semibold', avail < 0 && 'rounded bg-signal px-1')}>{mw(avail)}</span>
      </div>
    </div>
  )
}

/** Hover or focus a formula variable to see what it means. */
export function Tip({ t, d }: { t: string; d: string }) {
  return (
    <span className="group relative inline-block cursor-help border-b border-dotted border-ink/50 focus:outline-2 focus:outline-signal" tabIndex={0} aria-label={`${t}: ${d}`}>
      {t}
      <span
        role="tooltip"
        aria-hidden
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-60 -translate-x-1/2 rounded bg-ink px-3 py-2 font-sans text-[13px] font-normal leading-snug text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus:opacity-100"
      >
        {d}
      </span>
    </span>
  )
}

export function BudgetDelta({ before, after }: { before: Budget; after: Budget }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <Label>Before</Label>
        <div className="mt-2">
          <BudgetBar budget={before} compact />
        </div>
      </div>
      <div>
        <Label>After</Label>
        <div className="mt-2">
          <BudgetBar budget={after} compact />
        </div>
      </div>
    </div>
  )
}

/** Expected vs observed with an optional tolerance band. Handles negative values (imports). */
export function EvidenceBars({ ev, alert = false }: { ev: Evidence; alert?: boolean }) {
  const lo = Math.min(0, ev.expected, ev.observed)
  const hi = Math.max(ev.expected, ev.observed, (ev.tolerance ?? 0) + ev.expected) * 1.15 || 1
  const span = hi - lo
  const x = (v: number) => ((v - lo) / span) * 100
  const row = (label: string, v: number, strong: boolean, hot = false) => (
    <div className="grid grid-cols-[180px_1fr_72px] items-center gap-3">
      <div className="text-xs text-ink/70">{label}</div>
      <div className="relative h-5 rounded-sm bg-ink/[0.04]">
        <div className="absolute inset-y-0 w-px bg-ink/30" style={{ left: `${x(0)}%` }} />
        <div
          className={cx('absolute inset-y-1 rounded-[1px]', hot ? 'bg-signal' : strong ? 'bg-ink' : 'bg-ink/35')}
          style={{ left: `${Math.min(x(0), x(v))}%`, width: `${Math.abs(x(v) - x(0))}%` }}
        />
      </div>
      <div className="text-right font-mono text-xs">
        {v.toFixed(2)} {ev.unit}
      </div>
    </div>
  )
  return (
    <div className="space-y-2">
      {row(ev.expectedLabel, ev.expected, false)}
      {row(ev.observedLabel, ev.observed, true, alert)}
      {ev.tolerance !== undefined && (
        <div className="text-xs text-ink/60">
          Tolerance ({ev.toleranceLabel}): ±{ev.tolerance} {ev.unit}
        </div>
      )}
    </div>
  )
}

type Series = { label: string; values: (number | null)[]; style: 'ink' | 'signal' | 'ink-dashed' }

/** Minimal line chart, hand-drawn in SVG to keep the two-colour system exact. */
export function LineChart({
  xLabels,
  series,
  limit,
  limitLabel,
  yMax,
  unit,
}: {
  xLabels: string[]
  series: Series[]
  limit?: number
  limitLabel?: string
  yMax: number
  unit: string
}) {
  const W = 640
  const H = 220
  const pad = { l: 44, r: 16, t: 14, b: 28 }
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const px = (i: number) => pad.l + (xLabels.length === 1 ? 0 : (i / (xLabels.length - 1)) * iw)
  const py = (v: number) => pad.t + ih - (v / yMax) * ih
  const ticks = [0, yMax / 4, yMax / 2, (3 * yMax) / 4, yMax]
  const stroke = { ink: '#0f2a3d', signal: '#e8a33d', 'ink-dashed': '#0f2a3d' } as const

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Export decrease over time">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={py(t)} y2={py(t)} stroke="#0f2a3d" strokeOpacity={0.08} />
            <text x={pad.l - 8} y={py(t) + 4} textAnchor="end" className="fill-ink/50 font-mono" fontSize={10}>
              {t.toFixed(1)}
            </text>
          </g>
        ))}
        {xLabels.map((l, i) => (
          <text key={l} x={px(i)} y={H - 8} textAnchor="middle" className="fill-ink/50 font-mono" fontSize={10}>
            {l}
          </text>
        ))}
        {limit !== undefined && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={py(limit)} y2={py(limit)} stroke="#0f2a3d" strokeWidth={1.5} strokeDasharray="5 4" />
            <text x={W - pad.r} y={py(limit) - 6} textAnchor="end" className="fill-ink font-mono" fontSize={10.5}>
              {limitLabel}
            </text>
          </g>
        )}
        {series.map((s) => {
          const pts = s.values
            .map((v, i) => (v === null ? null : `${px(i)},${py(v)}`))
            .filter(Boolean)
            .join(' ')
          return (
            <g key={s.label}>
              <polyline
                points={pts}
                fill="none"
                stroke={stroke[s.style]}
                strokeWidth={s.style === 'ink-dashed' ? 1.5 : 2.25}
                strokeDasharray={s.style === 'ink-dashed' ? '2 4' : undefined}
                strokeLinejoin="round"
              />
              {s.values.map((v, i) =>
                v === null ? null : <circle key={i} cx={px(i)} cy={py(v)} r={3} fill="#fff" stroke={stroke[s.style]} strokeWidth={1.75} />,
              )}
            </g>
          )
        })}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink/70">
        {series.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-2">
            <svg width="22" height="6" aria-hidden>
              <line
                x1="0"
                x2="22"
                y1="3"
                y2="3"
                stroke={stroke[s.style]}
                strokeWidth={2}
                strokeDasharray={s.style === 'ink-dashed' ? '2 3' : undefined}
              />
            </svg>
            {s.label}
          </span>
        ))}
        <span className="text-ink/50">Values in {unit}</span>
      </figcaption>
    </figure>
  )
}
