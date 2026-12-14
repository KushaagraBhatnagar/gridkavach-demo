import { ChevronLeft, ChevronRight, FileWarning, Pause, Play, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { LAB, LAB_FRAMES, type OpStatus } from '../engine/budgetLab'
import { ledger } from '../engine/ledger'
import { DISCOM, FEEDER, availableBudget, mw } from '../engine/model'
import { type Incident, IncidentReport } from '../components/IncidentReport'
import { Button, Card, Label, Pill, cx } from '../components/ui'
import { BudgetBar, LineChart } from '../components/viz'

export function LabView() {
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [showReport, setShowReport] = useState(false)
  const last = LAB_FRAMES.length - 1
  const f = LAB_FRAMES[i]

  useEffect(() => {
    if (!playing) return
    if (i >= last) {
      setPlaying(false)
      return
    }
    const t = setTimeout(() => setI((n) => n + 1), 1800)
    return () => clearTimeout(t)
  }, [playing, i, last])

  const logged = useRef(false)
  useEffect(() => {
    if (i === last && !logged.current) {
      logged.current = true
      ledger.append('Reconcile', 'DISCREPANT', `F-07 · Vendor A fw 3.2 · expected ${mw(LAB.expectedMW)} observed ${mw(LAB.actualMW)} · group frozen`)
    }
  }, [i, last])

  const upto = <T,>(arr: T[]) => arr.map((v, k) => (k <= i ? v : null))
  const times = LAB_FRAMES.map((fr) => fr.time)
  const cViolated = f.c.actual > LAB.L

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <Label>Core innovation · Evidence-Based Safety Budget</Label>
          <h2 className="mt-1 text-2xl font-semibold leading-tight">
            Same arithmetic. Different evidence. Opposite outcome.
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink/75">
            Compromised firmware in one vendor group is told to go to {LAB.commandPct}% export. It goes to 0% and reports{' '}
            {LAB.commandPct}%. Config C is a conventional static cap that trusts device acknowledgements. Config E is GridKavach:
            unproven groups pay worst case, and capacity is charged at what the grid actually shows.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => setI((n) => Math.max(0, n - 1))} disabled={i === 0} aria-label="Previous step">
            <ChevronLeft size={15} />
          </Button>
          <Button variant="ghost" onClick={() => setI((n) => Math.min(last, n + 1))} disabled={i === last} aria-label="Next step">
            <ChevronRight size={15} />
          </Button>
          <Button variant="ghost" onClick={() => { setPlaying(false); setI(0) }} disabled={i === 0}>
            <RotateCcw size={14} /> Reset
          </Button>
          <Button
            className="px-4 py-2 text-sm"
            onClick={() => (i === last ? (setShowReport(false), setI(0), setPlaying(true)) : setPlaying((p) => !p))}
          >
            {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? 'Pause' : i === last ? 'Replay simulation' : 'Play simulation'}
          </Button>
        </div>
      </div>

      <ol className="grid grid-cols-5 gap-1" aria-label="Timeline">
        {LAB_FRAMES.map((fr, k) => (
          <li key={fr.time}>
            <button
              onClick={() => { setPlaying(false); setI(k) }}
              className={cx(
                'w-full border-t-2 pt-2 text-left transition-colors',
                k <= i ? 'border-ink' : 'border-ink/15',
              )}
            >
              <div className="font-mono text-xs text-ink/55">{fr.time}</div>
              <div className={cx('text-[13px]', k === i ? 'font-semibold' : 'text-ink/60')}>{fr.title}</div>
            </button>
          </li>
        ))}
      </ol>

      <p key={i} className="rise max-w-4xl text-sm text-ink/80">
        {f.narrative}
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Config C · Static cap"
          action={cViolated ? <Pill tone="alert">Limit exceeded · undetected</Pill> : <Pill tone="neutral">Trusts device</Pill>}
        >
          <div className="grid grid-cols-2 gap-4">
            <Metric label="What the system believes" value={f.c.believed} />
            <Metric label="What the grid actually lost" value={f.c.actual} alert={cViolated} />
          </div>
          <GaugeVsLimit believed={f.c.believed} actual={f.c.actual} />
          <OpList ops={f.c.ops} />
          <Note>{f.c.note}</Note>
        </Card>

        <Card
          title="Config E · GridKavach"
          action={f.e.frozen ? <Pill tone="alert">Group frozen</Pill> : <Pill tone="ok">Within limit</Pill>}
        >
          <div className="grid grid-cols-2 gap-4">
            <Metric label="Remaining authorization capacity" value={availableBudget(f.e.budget)} />
            <Metric label="What the grid actually lost" value={f.e.actual} />
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-3 border-y border-ink/8 py-2 text-xs">
            <SmallStat k="Unverified impact U" v={f.e.budget.U} />
            <SmallStat k="Weighted reservation w·U" v={f.e.budget.w * f.e.budget.U} />
            <SmallStat k="Proven impact A" v={f.e.budget.A} />
          </dl>
          <div className="mt-4">
            <Label>Feeder F-07</Label>
            <div className="mt-1.5">
              <BudgetBar budget={f.e.budget} />
            </div>
          </div>
          <div className="mt-4">
            <Label>DISCOM North circle · shared by all feeders</Label>
            <div className="mt-1.5">
              <BudgetBar
                budget={{
                  L: DISCOM.limitDownMW,
                  A: DISCOM.otherFeedersProvenMW + f.e.budget.A,
                  U: DISCOM.otherFeedersUnprovenMW + f.e.budget.U,
                  w: f.e.budget.w,
                }}
                compact
              />
            </div>
          </div>
          <OpList ops={f.e.ops} />
          <Note>{f.e.note}</Note>
        </Card>
      </div>

      <Card title="Export decrease on Feeder F-07">
        <LineChart
          xLabels={times}
          yMax={3.2}
          unit="MW"
          limit={LAB.L}
          limitLabel={`Feeder limit L↓ ${mw(LAB.L)}`}
          series={[
            { label: 'Config C · actual', values: upto(LAB_FRAMES.map((fr) => fr.c.actual)), style: 'signal' },
            { label: 'Config C · believed', values: upto(LAB_FRAMES.map((fr) => fr.c.believed)), style: 'ink-dashed' },
            { label: 'Config E · actual', values: upto(LAB_FRAMES.map((fr) => fr.e.actual)), style: 'ink' },
          ]}
        />
      </Card>

      {i === last && (
        <div className="rise flex flex-wrap items-end justify-between gap-4 rounded-md border border-ink/12 px-5 py-4">
          <div>
            <div className="font-mono text-4xl font-medium leading-none">{reductionPct}%</div>
            <div className="mt-2 text-sm text-ink/75">
              lower unintended export reduction than a static cap: {mw(LAB_FRAMES[last].e.actual)} vs{' '}
              {mw(LAB_FRAMES[last].c.actual)}.
            </div>
            <div className="mt-0.5 text-xs text-ink/55">In this simulated deceptive-firmware scenario only, not a general claim.</div>
          </div>
          <Button variant={showReport ? 'ghost' : 'primary'} onClick={() => setShowReport((v) => !v)}>
            <FileWarning size={14} /> {showReport ? 'Hide incident report' : 'View incident report'}
          </Button>
        </div>
      )}

      {i === last && showReport && <IncidentReport incident={LAB_INCIDENT} onClose={() => setShowReport(false)} />}

      {i === last && (
        <div className="rise grid gap-4 md:grid-cols-2">
          <Outcome
            icon={<ShieldAlert size={18} />}
            tone="alert"
            title="Config C"
            body={`Grid lost ${mw(LAB_FRAMES[last].c.actual)} against a ${mw(LAB.L)} limit. The dashboard still shows ${mw(LAB_FRAMES[last].c.believed)}. No alert.`}
          />
          <Outcome
            icon={<ShieldCheck size={18} />}
            tone="ok"
            title="Config E · GridKavach"
            body={`Real impact held at ${mw(LAB_FRAMES[last].e.actual)}. Deception detected in one ${15}-minute evidence interval. Group frozen; incident report drafted for review.`}
          />
        </div>
      )}

      <p className="text-xs text-ink/55">
        Assumes feeder SCADA at 15-minute resolution and a 4σ minimum detectable change of {mw(LAB.mdc)}. Without SCADA,
        delayed reconciliation depends on utility telemetry availability; this demo assumes an 8–12 hour smart-meter collection
        window. Figures are illustrative.
      </p>
    </div>
  )
}

const reductionPct = (
  ((LAB_FRAMES[LAB_FRAMES.length - 1].c.actual - LAB_FRAMES[LAB_FRAMES.length - 1].e.actual) /
    LAB_FRAMES[LAB_FRAMES.length - 1].c.actual) *
  100
).toFixed(1)

const LAB_INCIDENT: Incident = {
  id: 'INC-F07-0001',
  detectedAt: '11:15 · first evidence interval after OP-1',
  node: `${FEEDER.name} · ${FEEDER.substation}`,
  trustGroup: 'Vendor A · fw 3.2',
  sites: '400 homes · Block North (G1)',
  expectedMW: LAB.expectedMW,
  observedMW: LAB.actualMW,
  mdcMW: LAB.mdc,
  evidenceSource: 'Feeder SCADA, 15-min interval (utility-owned)',
  history: [
    { op: 'OP-1', decision: 'Admitted', detail: 'G1 100%→80% · worst case 0.96 MW reserved' },
    { op: 'OP-2', decision: 'Held', detail: 'G2 · insufficient headroom' },
    { op: 'OP-3', decision: 'Held', detail: 'G3 · insufficient headroom' },
  ],
  containment: [
    'A charged at the observed 0.96 MW, not the reported 0.19 MW',
    'Vendor A · fw 3.2 frozen: every further command needs the Independent Reviewer key',
    'OP-2 and OP-3 refused; the emergency path stays open',
    'Unfreeze needs a quorum review plus a Consistent test operation',
  ],
}

function SmallStat({ k, v }: { k: string; v: number }) {
  return (
    <div>
      <dt className="text-ink/55">{k}</dt>
      <dd className="font-mono text-[13px] text-ink">{mw(v)}</dd>
    </div>
  )
}

function Metric({ label, value, alert }: { label: string; value: number; alert?: boolean }) {
  return (
    <div>
      <div className="text-xs text-ink/60">{label}</div>
      <div className={cx('mt-0.5 inline-block font-mono text-3xl font-medium', alert && 'rounded-sm bg-signal px-1.5 text-ink')}>{mw(value)}</div>
    </div>
  )
}

function GaugeVsLimit({ believed, actual }: { believed: number; actual: number }) {
  const max = 3.2
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`
  return (
    <div className="relative mt-4 h-7 rounded-sm border border-ink/20">
      <div className={cx('absolute inset-y-0 left-0', actual > LAB.L ? 'bg-signal' : 'bg-ink/80')} style={{ width: pct(actual) }} />
      <div className="absolute inset-y-0 border-r-2 border-dashed border-white" style={{ width: pct(believed) }} />
      <div className="absolute -top-1 -bottom-1 w-0.5 bg-ink" style={{ left: pct(LAB.L) }} title="Feeder limit" />
      <div className="absolute -top-5 -translate-x-1/2 font-mono text-[10px] text-ink/70" style={{ left: pct(LAB.L) }}>
        L
      </div>
    </div>
  )
}

function OpList({ ops }: { ops: OpStatus[] }) {
  return (
    <ul className="mt-4 divide-y divide-ink/8 border-y border-ink/8">
      {ops.length === 0 && <li className="py-2 text-xs text-ink/50">No operations yet</li>}
      {ops.map((o) => (
        <li key={o.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
          <span>
            <span className="font-mono text-xs text-ink/55">{o.id}</span> <span className="text-ink/80">{o.area}</span>
          </span>
          <Pill tone={o.tone}>{o.status}</Pill>
        </li>
      ))}
    </ul>
  )
}

const Note = ({ children }: { children: ReactNode }) => <p className="mt-3 text-xs text-ink/65">{children}</p>

function Outcome({ icon, tone, title, body }: { icon: ReactNode; tone: 'ok' | 'alert'; title: string; body: string }) {
  return (
    <div className={cx('flex gap-3 rounded-md border p-4', tone === 'alert' ? 'border-signal bg-signal/10' : 'border-ink bg-ink text-white')}>
      <span className="mt-0.5">{icon}</span>
      <div>
        <div className="font-semibold">{title}</div>
        <p className={cx('mt-1 text-sm', tone === 'ok' ? 'text-white/85' : 'text-ink/80')}>{body}</p>
      </div>
    </div>
  )
}
