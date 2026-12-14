import {
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  FileWarning,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { FeederMap } from '../components/FeederMap'
import { type Incident, IncidentReport } from '../components/IncidentReport'
import { LabChart } from '../components/LabChart'
import { AnimatedNumber, Button, Card, Expander, Label, Pill, cx } from '../components/ui'
import { BudgetBar, Tip, VAR_TIPS, VarSwatch } from '../components/viz'
import { LAB, LAB_SETUP, type LabFrame, fmt } from '../engine/budgetLab'
import { ledger } from '../engine/ledger'
import { FEEDER, availableBudget } from '../engine/model'
import { demo, goTo, useDemo } from '../state/demo'

const FRAMES = LAB.frames
const LAST = FRAMES.length - 1
const BASE_MS = 3200

export function LabView() {
  const i = useDemo((s) => s.labStep)
  const playing = useDemo((s) => s.playing)
  const speed = useDemo((s) => s.speed)
  const mathOpen = useDemo((s) => s.mathOpen)
  const [side, setSide] = useState<'c' | 'e'>('e')
  const [showReport, setShowReport] = useState(false)
  const f = FRAMES[i]

  useEffect(() => {
    if (!playing) return
    if (i >= LAST) {
      demo.set({ playing: false })
      return
    }
    const t = setTimeout(() => demo.set((s) => ({ labStep: Math.min(LAST, s.labStep + 1) })), BASE_MS / speed)
    return () => clearTimeout(t)
  }, [playing, i, speed])

  const logged = useRef(false)
  useEffect(() => {
    if (f.e.frozen && !logged.current) {
      logged.current = true
      ledger.setSource('Interactive Demo')
      ledger.append(
        'Reconcile',
        LAB.reconcile.result,
        `F-07 · Vendor A fw 3.2 · expected ${fmt(LAB.expectedPerOp)} MW, observed ${fmt(LAB.gridkavachActual)} MW · group frozen`,
      )
      ledger.append('Grid Authority', 'INCIDENT DRAFTED', `${LAB_INCIDENT.id} · awaiting human review · not submitted`)
    }
  }, [f.e.frozen])

  const setStep = (n: number) => demo.set({ labStep: Math.max(0, Math.min(LAST, n)), playing: false })
  const restart = () => {
    setShowReport(false)
    demo.set({ labStep: 0, playing: true })
  }

  return (
    <div className="space-y-6">
      <header>
        <Label>Interactive Demo · Evidence-Based Safety Budget</Label>
        <h1 className="mt-1 text-[28px] font-semibold leading-tight">Same request. Different evidence. Opposite outcome.</h1>
        <p className="mt-2 max-w-3xl text-[16px] leading-relaxed text-ink/75">
          Compromised firmware is told to go to {LAB_SETUP.commandPct}% export. It goes to {LAB_SETUP.firmwareActualPct}% and reports{' '}
          {LAB_SETUP.commandPct}%. Watch a conventional static cap and GridKavach handle the same requests on the same simulated feeder.
        </p>
      </header>

      {/* control bar */}
      <div id="lab-controls" className="sticky top-0 z-20 rounded-lg border border-ink/12 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => (i === LAST ? restart() : demo.set((s) => ({ playing: !s.playing })))}>
            {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{' '}
            {playing ? 'Pause' : i === 0 ? 'Start' : i === LAST ? 'Replay' : 'Resume'}
          </Button>
          <Button variant="ghost" onClick={() => setStep(i - 1)} disabled={i === 0} aria-label="Previous step">
            <ChevronLeft size={16} aria-hidden /> <span className="hidden sm:inline">Previous</span>
          </Button>
          <Button variant="ghost" onClick={() => setStep(i + 1)} disabled={i === LAST} aria-label="Next step">
            <span className="hidden sm:inline">Next</span> <ChevronRight size={16} aria-hidden />
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setShowReport(false)
              setStep(0)
            }}
            disabled={i === 0}
            aria-label="Restart"
          >
            <RotateCcw size={15} aria-hidden /> <span className="hidden sm:inline">Restart</span>
          </Button>
          <div className="ml-auto flex items-center gap-3">
            <div role="radiogroup" aria-label="Playback speed" className="flex rounded-md border border-ink/20 p-0.5">
              {([0.5, 1, 2] as const).map((sp) => (
                <button
                  key={sp}
                  role="radio"
                  aria-checked={speed === sp}
                  onClick={() => demo.set({ speed: sp })}
                  className={cx('min-h-10 min-w-11 rounded px-2 font-mono text-sm', speed === sp ? 'bg-ink text-white' : 'text-ink/70 hover:text-ink')}
                >
                  {sp}×
                </button>
              ))}
            </div>
            <span className="font-mono text-sm text-ink/70" aria-live="polite">
              Step {i + 1} of {FRAMES.length}
            </span>
          </div>
        </div>
        <ol className="mt-2 grid grid-cols-7 gap-1" aria-label="Story steps">
          {FRAMES.map((fr, k) => (
            <li key={fr.step}>
              <button
                onClick={() => setStep(k)}
                aria-current={k === i ? 'step' : undefined}
                aria-label={`Step ${k + 1}: ${fr.title}`}
                title={fr.title}
                className="flex h-6 w-full items-center"
              >
                <span
                  className={cx(
                    'block h-2 w-full rounded-full transition-colors duration-300',
                    k <= i ? 'bg-ink' : 'bg-ink/12',
                    k === i && 'ring-2 ring-signal ring-offset-1',
                  )}
                />
              </button>
            </li>
          ))}
        </ol>
      </div>

      {/* caption */}
      <div id="lab-caption" key={i} className="rise rounded-lg border-l-4 border-ink bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,42,61,0.06)]">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-mono text-sm text-ink/60">{f.time}</span>
          <h2 className="text-lg font-semibold">{f.title}</h2>
        </div>
        <p className="mt-1 text-[16px] leading-relaxed text-ink/85">{f.caption}</p>
      </div>

      {/* mobile C/E toggle */}
      <div role="tablist" aria-label="Choose approach" className="flex rounded-md border border-ink/20 p-0.5 md:hidden">
        {(['c', 'e'] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={side === k}
            onClick={() => setSide(k)}
            className={cx('min-h-11 flex-1 rounded text-[15px] font-medium', side === k ? 'bg-ink text-white' : 'text-ink/70')}
          >
            {k === 'c' ? 'Static cap' : 'GridKavach'}
          </button>
        ))}
      </div>

      <div id="lab-compare" className="grid gap-4 md:grid-cols-2">
        <div className={cx(side !== 'c' && 'hidden md:block')}>
          <ComparisonCard kind="c" f={f} />
        </div>
        <div id="lab-gridkavach" className={cx(side !== 'e' && 'hidden md:block')}>
          <ComparisonCard kind="e" f={f} />
        </div>
      </div>

      <Card title="Feeder F-07 · simulated blocks" id="lab-map">
        <FeederMap groups={f.groups} />
      </Card>

      <div id="math" className="scroll-mt-28">
        <MathPanel f={f} open={mathOpen} onToggle={() => demo.set((s) => ({ mathOpen: !s.mathOpen }))} />
      </div>

      <Card title="Export decrease on Feeder F-07" id="lab-chart">
        <LabChart points={LAB.points} revealIdx={f.chartIdx} L={LAB.L} evidenceIdx={LAB.points.length - 1} />
      </Card>

      {i === LAST && (
        <section id="lab-outcome" className="rise scroll-mt-28 space-y-4" aria-label="Outcome">
          <div className="rounded-lg border border-ink/15 bg-white px-6 py-5 shadow-[0_1px_2px_rgba(15,42,61,0.06)]">
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div className="font-mono text-5xl font-medium leading-none">
                <AnimatedNumber value={LAB.reductionPct} digits={1} suffix="%" />
              </div>
              <p className="max-w-2xl text-[16px] text-ink/85">
                lower. GridKavach limited the simulated impact to <b className="font-mono">{fmt(LAB.gridkavachActual)} MW</b>, compared with{' '}
                <b className="font-mono">{fmt(LAB.staticActual)} MW</b> under the static cap.
              </p>
            </div>
            <p className="mt-2 text-sm text-ink/60">Illustrative simulation result, deceptive firmware scenario. Not real-world performance.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={restart}>
                <RotateCcw size={15} aria-hidden /> Replay
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  demo.set({ mathOpen: true })
                  document.getElementById('math')?.scrollIntoView({ behavior: 'smooth' })
                }}
              >
                <BookOpenCheck size={15} aria-hidden /> Understand the Mathematics
              </Button>
              <Button variant="ghost" onClick={() => goTo('ledger')}>
                <ScrollText size={15} aria-hidden /> View Audit Evidence
              </Button>
              <Button variant="ghost" onClick={() => goTo('scenarios')}>
                <ListChecks size={15} aria-hidden /> Explore Another Scenario
              </Button>
              <Button variant="ghost" onClick={() => setShowReport((v) => !v)} aria-expanded={showReport}>
                <FileWarning size={15} aria-hidden /> {showReport ? 'Hide incident report' : 'View incident report'}
              </Button>
            </div>
          </div>
          {showReport && <IncidentReport incident={LAB_INCIDENT} onClose={() => setShowReport(false)} />}
          <div className="grid gap-4 md:grid-cols-2">
            <Outcome icon={<ShieldAlert size={18} />} tone="alert" title="Conventional static cap">
              The grid lost {fmt(LAB.staticActual)} MW against a {fmt(LAB.L)} MW limit while the dashboard showed {fmt(LAB.staticBelieved)} MW. No
              alert.
            </Outcome>
            <Outcome icon={<ShieldCheck size={18} />} tone="ok" title="GridKavach evidence-based budget">
              Real impact held at {fmt(LAB.gridkavachActual)} MW. Deception found in one {FEEDER.evidenceIntervalMin}-minute evidence interval. Group
              frozen; incident drafted for human review.
            </Outcome>
          </div>
        </section>
      )}

      <p className="text-sm text-ink/60">
        Assumes feeder SCADA at {FEEDER.evidenceIntervalMin}-minute resolution and a 4σ minimum detectable change of {fmt(LAB.mdc)} MW. Without
        SCADA, delayed reconciliation depends on utility telemetry availability; this demo assumes an 8–12 hour smart-meter collection window.
        All figures are simulated.
      </p>
    </div>
  )
}

/* -------------------------------------------------------------------------- */

function ComparisonCard({ kind, f }: { kind: 'c' | 'e'; f: LabFrame }) {
  const isE = kind === 'e'
  const { c, e } = f
  const NA = <span className="text-ink/50">Not available in this approach</span>
  const exceeded = !isE && c.actual > LAB.L + 1e-9
  const ops = isE ? e.ops : c.ops
  return (
    <section
      className={cx('h-full rounded-lg border bg-white shadow-[0_1px_2px_rgba(15,42,61,0.06)]', isE ? 'border-ink/45' : 'border-ink/15')}
      aria-label={isE ? 'GridKavach Evidence-Based Budget' : 'Conventional Static Cap'}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 px-5 py-3">
        <h3 className="text-[16px] font-semibold">{isE ? 'GridKavach Evidence-Based Budget' : 'Conventional Static Cap'}</h3>
        {isE ? (
          e.frozen ? <Pill tone="alert">Group frozen</Pill> : <Pill tone="ok">Within limit</Pill>
        ) : exceeded ? (
          <Pill tone="alert">Limit exceeded · undetected</Pill>
        ) : (
          <Pill tone="neutral">Trusts device reports</Pill>
        )}
      </header>

      <div className="px-5 pt-4">
        <div className="text-sm text-ink/65">Actual grid impact (simulator ground truth)</div>
        <div className={cx('mt-1 inline-block font-mono text-4xl font-medium', exceeded && 'rounded bg-signal px-2')}>
          <AnimatedNumber value={isE ? e.actual : c.actual} /> <span className="text-xl">MW</span>
        </div>
      </div>

      <dl className="mt-3 divide-y divide-ink/8 border-t border-ink/8 text-[15px]">
        <Row k="Authorization decision">
          <Pill tone={isE ? e.decisionTone : c.decisionTone}>{isE ? e.decision : c.decision}</Pill>
        </Row>
        <Row k="Expected impact">
          <Mono v={isE ? e.expected : c.expected} />
        </Row>
        <Row k="Independently observed impact">
          {isE ? e.observed === null ? <span className="text-ink/60">Awaiting meter evidence</span> : <Mono v={e.observed} /> : NA}
        </Row>
        <Row k="Remaining capacity">
          {isE ? (
            <span>
              <VarSwatch v="avail" />
              <Mono v={availableBudget(e.budget)} />
            </span>
          ) : (
            <span>
              <Mono v={c.remaining} /> <span className="block text-sm text-ink/55">based on device reports</span>
            </span>
          )}
        </Row>
        <Row k="Pending evidence">
          {isE ? (
            e.budget.U > 0 ? (
              <span>
                <VarSwatch v="wU" />
                <Mono v={e.budget.U} /> unproven
              </span>
            ) : (
              <span className="text-ink/60">None</span>
            )
          ) : (
            NA
          )}
        </Row>
        <Row k="Operation status">
          <ul className="space-y-1">
            {ops.length === 0 && <li className="text-ink/55">No operations yet</li>}
            {ops.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-end gap-2">
                <span className="font-mono text-xs text-ink/60">{o.id}</span>
                <Pill tone={o.tone}>{o.status}</Pill>
              </li>
            ))}
          </ul>
        </Row>
      </dl>
    </section>
  )
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-5 py-2.5">
      <dt className="text-ink/70">{k}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

const Mono = ({ v }: { v: number }) => (
  <span className="font-mono">
    <AnimatedNumber value={v} /> MW
  </span>
)

function MathPanel({ f, open, onToggle }: { f: LabFrame; open: boolean; onToggle: () => void }) {
  const b = f.e.budget
  return (
    <Card
      title="The mathematics, live"
      action={
        <Button variant="ghost" onClick={onToggle} aria-expanded={open} aria-controls="math-body">
          {open ? 'Hide technical details' : 'Show technical details'}
        </Button>
      }
    >
      <div className="font-mono text-lg">
        Available = <Tip t="L" d={VAR_TIPS.L} /> − <VarSwatch v="A" />
        <Tip t="A" d={VAR_TIPS.A} /> − <Tip t="w" d={VAR_TIPS.w} /> × <VarSwatch v="wU" />
        <Tip t="U" d={VAR_TIPS.U} />
      </div>
      <div className="mt-1 font-mono text-[16px] text-ink/85" aria-live="polite">
        = {fmt(b.L)} − {fmt(b.A)} − {b.w} × {fmt(b.U)} = <b>{fmt(availableBudget(b))} MW</b>
      </div>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Quantity k="Physical impact" sub="What the grid actually lost (simulator ground truth)" v={f.e.actual} />
        <Quantity k="Worst-case basis" sub="Full available power of the unproven group" v={f.e.worstCaseBasis} />
        <Quantity k="Weighted reservation w × U" sub={`${b.w} × ${fmt(b.U)} MW held aside`} v={b.w * b.U} swatch="wU" />
        <Quantity k="Remaining capacity" sub="What new requests can still use" v={availableBudget(b)} swatch="avail" />
      </dl>

      <div id="math-body" hidden={!open} className="mt-5 space-y-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <Label>Feeder F-07</Label>
            <div className="mt-2">
              <BudgetBar budget={b} label="Feeder F-07" />
            </div>
          </div>
          <div>
            <Label>DISCOM North circle · shared by all feeders</Label>
            <div className="mt-2">
              <BudgetBar budget={f.e.discom} label="DISCOM North circle" />
            </div>
          </div>
        </div>
        <p className="text-[15px] text-ink/75">
          An operation is admitted only if both nodes have Available ≥ w × ΔP. The reservation is written when the Grid Token is issued.
          Unproven groups are charged their worst case. When meters agree, U moves into A at the observed value; when they disagree, A is
          charged at the observed value and the group is frozen.
        </p>
      </div>

      <div className="mt-3">
        <Expander label="Explain in simple words">
          <p className="max-w-3xl text-[16px] leading-relaxed text-ink/85">
            Until the grid proves what an operation really did, GridKavach assumes the worst and keeps extra capacity aside, so further
            requests cannot pile up unchecked.
          </p>
        </Expander>
      </div>
    </Card>
  )
}

function Quantity({ k, sub, v, swatch }: { k: string; sub: string; v: number; swatch?: 'A' | 'wU' | 'avail' }) {
  return (
    <div className="rounded-md border border-ink/10 px-4 py-3">
      <dt className="text-sm font-medium text-ink/80">
        {swatch && <VarSwatch v={swatch} />}
        {k}
      </dt>
      <dd className="mt-1 font-mono text-2xl">
        <AnimatedNumber value={v} /> <span className="text-base">MW</span>
      </dd>
      <div className="mt-0.5 text-[13px] text-ink/60">{sub}</div>
    </div>
  )
}

function Outcome({ icon, tone, title, children }: { icon: ReactNode; tone: 'ok' | 'alert'; title: string; children: ReactNode }) {
  return (
    <div className={cx('flex gap-3 rounded-lg border p-5', tone === 'alert' ? 'border-signal bg-signal/10' : 'border-ink bg-ink text-white')}>
      <span className="mt-0.5" aria-hidden>
        {icon}
      </span>
      <div>
        <div className="font-semibold">{title}</div>
        <p className={cx('mt-1 text-[15px]', tone === 'ok' ? 'text-white/85' : 'text-ink/80')}>{children}</p>
      </div>
    </div>
  )
}

const finalOps = LAB.frames[LAST].e.ops

export const LAB_INCIDENT: Incident = {
  id: 'INC-F07-0001',
  detectedAt: '11:15 · first evidence interval after OP-1',
  node: `${FEEDER.name} · ${FEEDER.substation}`,
  trustGroup: 'Vendor A · fw 3.2',
  sites: '400 homes · Block North (G1)',
  authorizedOperation: `OP-1 · G1 export limit 100% → ${LAB_SETUP.commandPct}% · Grid Token issued, worst case ${fmt(LAB.worstCaseBasis)} MW reserved`,
  expectedMW: LAB.expectedPerOp,
  observedMW: LAB.gridkavachActual,
  mdcMW: LAB.mdc,
  evidenceSource: 'Feeder SCADA, 15-min interval (utility-owned)',
  evidenceQuality: `Feeder-level measurement; the gap is ${(Math.abs(LAB.gridkavachActual - LAB.expectedPerOp) / LAB.mdc).toFixed(1)}× the minimum detectable change`,
  history: finalOps.map((o) => ({ op: o.id, decision: o.status.split(' · ')[0], detail: `${o.group} · ${o.area}` })),
  containment: [
    `A charged at the observed ${fmt(LAB.gridkavachActual)} MW, not the reported ${fmt(LAB.expectedPerOp)} MW`,
    'Vendor A · fw 3.2 frozen: every further command needs the Independent Reviewer key',
    'OP-2 and OP-3 refused; the emergency path stays open',
    'Unfreeze needs a quorum review plus a Consistent test operation',
  ],
}
