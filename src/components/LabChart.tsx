import { useState } from 'react'
import type { ChartPoint } from '../engine/budgetLab'
import { COLORS } from '../design/tokens'
import { Expander } from './ui'

const INK = COLORS.ink
const SIG = COLORS.signal

/**
 * Export decrease on the feeder over time, wired to the engine's chart points.
 * Shows the static cap's hidden gap (believed vs actual), the limit L, the
 * moment meter evidence arrives, and the current step.
 */
export function LabChart({
  points,
  revealIdx,
  L,
  evidenceIdx,
}: {
  points: ChartPoint[]
  revealIdx: number
  L: number
  evidenceIdx: number
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 720
  const H = 280
  const pad = { l: 56, r: 20, t: 20, b: 52 }
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const yMax = Math.max(3.2, ...points.map((p) => p.cActual)) * 1.05
  const px = (i: number) => pad.l + (i / (points.length - 1)) * iw
  const py = (v: number) => pad.t + ih - (v / yMax) * ih
  const ticks = [0, 0.8, 1.6, 2.4, 3.2].filter((t) => t <= yMax)
  const shown = points.slice(0, revealIdx + 1)
  const line = (key: keyof Omit<ChartPoint, 'time'>) => shown.map((p, i) => `${px(i)},${py(p[key])}`).join(' ')
  const gapPoly =
    shown.length > 1
      ? [...shown.map((p, i) => `${px(i)},${py(p.cActual)}`), ...shown.map((p, i) => `${px(i)},${py(p.cBelieved)}`).reverse()].join(' ')
      : ''
  const last = shown[shown.length - 1]
  const gap = last ? last.cActual - last.cBelieved : 0
  const hp = hover !== null && hover <= revealIdx ? points[hover] : null

  return (
    <figure>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full"
          role="img"
          aria-labelledby="labchart-title labchart-desc"
          onMouseLeave={() => setHover(null)}
        >
          <title id="labchart-title">Export decrease on Feeder F-07 over time</title>
          <desc id="labchart-desc">
            {last
              ? `At ${last.time}: static cap actual ${last.cActual.toFixed(2)} MW, static cap believed ${last.cBelieved.toFixed(2)} MW, GridKavach actual ${last.eActual.toFixed(2)} MW. Limit ${L.toFixed(2)} MW.`
              : 'No data yet.'}
          </desc>

          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={py(t)} y2={py(t)} stroke={INK} strokeOpacity={0.08} />
              <text x={pad.l - 10} y={py(t) + 4} textAnchor="end" fontSize={12} fill={INK} fillOpacity={0.6} fontFamily="IBM Plex Mono">
                {t.toFixed(1)}
              </text>
            </g>
          ))}
          <text x={14} y={pad.t + ih / 2} transform={`rotate(-90 14 ${pad.t + ih / 2})`} textAnchor="middle" fontSize={12} fill={INK} fillOpacity={0.7}>
            Export decrease (MW)
          </text>
          {points.map((p, i) => (
            <text key={p.time} x={px(i)} y={H - 30} textAnchor="middle" fontSize={12} fill={INK} fillOpacity={i <= revealIdx ? 0.7 : 0.3} fontFamily="IBM Plex Mono">
              {p.time}
            </text>
          ))}
          <text x={pad.l + iw / 2} y={H - 8} textAnchor="middle" fontSize={12} fill={INK} fillOpacity={0.7}>
            Time
          </text>

          {/* limit L */}
          <line x1={pad.l} x2={W - pad.r} y1={py(L)} y2={py(L)} stroke={INK} strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={pad.l + 6} y={py(L) - 7} textAnchor="start" fontSize={12} fill={INK} fontFamily="IBM Plex Mono">
            Feeder limit L = {L.toFixed(2)} MW
          </text>

          {/* meter evidence marker */}
          <line x1={px(evidenceIdx)} x2={px(evidenceIdx)} y1={pad.t} y2={pad.t + ih} stroke={INK} strokeOpacity={revealIdx >= evidenceIdx ? 0.5 : 0.15} strokeDasharray="2 3" />
          <text x={px(evidenceIdx) - 6} y={pad.t + 12} textAnchor="end" fontSize={11} fill={INK} fillOpacity={revealIdx >= evidenceIdx ? 0.8 : 0.35}>
            Meter evidence
          </text>

          {/* current step */}
          <rect x={px(revealIdx) - 14} y={pad.t} width={28} height={ih} fill={INK} fillOpacity={0.04} />

          {/* hidden gap of the static cap */}
          {gapPoly && <polygon points={gapPoly} fill={SIG} fillOpacity={0.16} />}

          <polyline points={line('cActual')} fill="none" stroke={SIG} strokeWidth={3} strokeLinejoin="round" />
          <polyline points={line('cBelieved')} fill="none" stroke={INK} strokeWidth={1.75} strokeDasharray="2 4" strokeLinejoin="round" />
          <polyline points={line('eActual')} fill="none" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          {shown.map((p, i) => (
            <g key={p.time}>
              <circle cx={px(i)} cy={py(p.cActual)} r={4} fill="#fff" stroke={SIG} strokeWidth={2} />
              <rect x={px(i) - 3.5} y={py(p.cBelieved) - 3.5} width={7} height={7} fill="#fff" stroke={INK} strokeWidth={1.5} />
              <circle cx={px(i)} cy={py(p.eActual)} r={4} fill={INK} />
            </g>
          ))}

          {/* gap callout */}
          {last && gap > 0.005 && (
            <g>
              <line x1={px(revealIdx) + 10} x2={px(revealIdx) + 10} y1={py(last.cActual)} y2={py(last.cBelieved)} stroke={INK} strokeWidth={1} />
              <rect x={px(revealIdx) - 150} y={(py(last.cActual) + py(last.cBelieved)) / 2 - 13} width={150 - 14} height={24} rx={4} fill="#fff" stroke={SIG} />
              <text x={px(revealIdx) - 22} y={(py(last.cActual) + py(last.cBelieved)) / 2 + 4} textAnchor="end" fontSize={12} fill={INK} fontFamily="IBM Plex Mono">
                Hidden gap {gap.toFixed(2)} MW
              </text>
            </g>
          )}

          {/* hover targets */}
          {points.map((p, i) => (
            <rect
              key={`h-${p.time}`}
              x={px(i) - iw / (points.length - 1) / 2}
              y={pad.t}
              width={iw / (points.length - 1)}
              height={ih}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
          ))}
        </svg>
        {hp && hover !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-md border border-ink/15 bg-white px-3 py-2 text-xs shadow-md"
            style={{ left: `${(px(hover) / W) * 100}%`, transform: hover > points.length / 2 ? 'translateX(-105%)' : 'translateX(5%)' }}
          >
            <div className="font-mono font-medium">{hp.time}</div>
            <div className="mt-1 font-mono">Static cap · actual {hp.cActual.toFixed(2)} MW</div>
            <div className="font-mono">Static cap · believed {hp.cBelieved.toFixed(2)} MW</div>
            <div className="font-mono">GridKavach · actual {hp.eActual.toFixed(2)} MW</div>
          </div>
        )}
      </div>

      <figcaption className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink/75">
        <LegendItem kind="c-actual" label="Static cap · actual" />
        <LegendItem kind="c-believed" label="Static cap · believed" />
        <LegendItem kind="e-actual" label="GridKavach · actual" />
        <LegendItem kind="gap" label="Hidden gap (static cap)" />
      </figcaption>

      <div className="mt-3 rounded-md bg-ink/[0.03] px-4 py-3 text-[15px] text-ink/80">
        <span className="font-semibold">What does this graph show?</span> The amber line is what the static cap really let happen,
        and the dotted line is what it believed. The shaded area between them is damage nobody saw. The solid navy line is
        GridKavach: it stays flat after the first operation because later requests were held until meter evidence arrived.
      </div>

      <div className="mt-2">
        <Expander label="Show data table">
          <table className="w-full max-w-lg text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-ink/60">
              <tr>
                <th className="py-1 pr-4 font-medium">Time</th>
                <th className="py-1 pr-4 font-medium">Static · actual</th>
                <th className="py-1 pr-4 font-medium">Static · believed</th>
                <th className="py-1 font-medium">GridKavach · actual</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {shown.map((p) => (
                <tr key={p.time} className="border-t border-ink/8">
                  <td className="py-1 pr-4">{p.time}</td>
                  <td className="py-1 pr-4">{p.cActual.toFixed(2)}</td>
                  <td className="py-1 pr-4">{p.cBelieved.toFixed(2)}</td>
                  <td className="py-1">{p.eActual.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Expander>
      </div>
    </figure>
  )
}

function LegendItem({ kind, label }: { kind: 'c-actual' | 'c-believed' | 'e-actual' | 'gap'; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg width="26" height="12" aria-hidden>
        {kind === 'c-actual' && (
          <>
            <line x1="0" x2="26" y1="6" y2="6" stroke={SIG} strokeWidth={3} />
            <circle cx="13" cy="6" r="3.5" fill="#fff" stroke={SIG} strokeWidth={2} />
          </>
        )}
        {kind === 'c-believed' && (
          <>
            <line x1="0" x2="26" y1="6" y2="6" stroke={INK} strokeWidth={1.75} strokeDasharray="2 3" />
            <rect x="10" y="3" width="6" height="6" fill="#fff" stroke={INK} strokeWidth={1.5} />
          </>
        )}
        {kind === 'e-actual' && (
          <>
            <line x1="0" x2="26" y1="6" y2="6" stroke={INK} strokeWidth={3} />
            <circle cx="13" cy="6" r="3.5" fill={INK} />
          </>
        )}
        {kind === 'gap' && <rect x="0" y="1" width="26" height="10" fill={SIG} fillOpacity={0.25} />}
      </svg>
      {label}
    </span>
  )
}
