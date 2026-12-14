import { ArrowRight, Gauge, KeyRound, Play, RotateCcw, Scale } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { SCENARIOS, type Pillar, type StepView, newCtx } from '../engine/scenarios'
import { Button, Card, Checks, Json, Label, Pill, cx } from '../components/ui'
import { BudgetDelta, EvidenceBars } from '../components/viz'

const pillarIcon: Record<Pillar, typeof KeyRound> = { Verify: KeyRound, Contain: Gauge, Reconcile: Scale }

export function ScenariosView({ onOpenLab }: { onOpenLab: () => void }) {
  const [activeId, setActiveId] = useState(SCENARIOS[0].id)
  const [views, setViews] = useState<StepView[]>([])
  const [busy, setBusy] = useState(false)
  const ctxRef = useRef(newCtx())
  const scenario = useMemo(() => SCENARIOS.find((s) => s.id === activeId)!, [activeId])
  const done = views.length >= scenario.steps.length

  const select = (id: string) => {
    ctxRef.current = newCtx()
    setViews([])
    setActiveId(id)
  }
  const reset = () => select(activeId)

  const runNext = async () => {
    if (done || busy) return
    setBusy(true)
    try {
      const v = await scenario.steps[views.length].run(ctxRef.current)
      setViews((prev) => [...prev, v])
    } finally {
      setBusy(false)
    }
  }

  const pillars: Pillar[] = ['Verify', 'Contain', 'Reconcile']

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <nav aria-label="Scenarios" className="space-y-5">
        {pillars.map((p) => {
          const Icon = pillarIcon[p]
          return (
            <div key={p}>
              <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink/55">
                <Icon size={14} /> {p}
              </div>
              <ul className="space-y-1">
                {SCENARIOS.filter((s) => s.pillar === p).map((s) => (
                  <li key={s.id}>
                    <button
                      onClick={() => select(s.id)}
                      className={cx(
                        'w-full rounded-sm border px-3 py-2 text-left text-[13px] transition-colors',
                        s.id === activeId ? 'border-ink bg-ink text-white' : 'border-transparent hover:border-ink/20',
                      )}
                    >
                      {s.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
        <button
          onClick={onOpenLab}
          className="group w-full rounded-sm border border-signal bg-signal/10 px-3 py-3 text-left"
        >
          <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink/70">Core innovation</div>
          <div className="mt-1 flex items-center justify-between text-[13px] font-medium">
            Deceptive firmware vs. evidence
            <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
          </div>
        </button>
      </nav>

      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/10 pb-4">
          <div>
            <Label>{scenario.pillar}</Label>
            <h2 className="mt-1 text-xl font-semibold">{scenario.title}</h2>
            <p className="mt-1 text-sm text-ink/70">{scenario.question}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-ink/55">
              Step {Math.min(views.length + 1, scenario.steps.length)} / {scenario.steps.length}
            </span>
            <Button variant="ghost" onClick={reset} disabled={!views.length}>
              <RotateCcw size={14} /> Reset
            </Button>
            <Button onClick={runNext} disabled={done || busy}>
              <Play size={14} /> {done ? 'Complete' : `Run: ${scenario.steps[views.length].title}`}
            </Button>
          </div>
        </div>

        {!views.length && (
          <div className="rounded-md border border-dashed border-ink/25 px-6 py-12 text-center text-sm text-ink/60">
            Press <span className="font-medium text-ink">Run</span> to execute the first step. Signatures and hashes are
            computed live in your browser.
          </div>
        )}

        <ol className="space-y-4">
          {views.map((v, i) => (
            <li key={i} className="rise">
              <StepCard index={i + 1} view={v} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

function StepCard({ index, view }: { index: number; view: StepView }) {
  return (
    <Card pad={false}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 px-4 py-3">
        <div className="min-w-0">
          <div className="font-mono text-[11px] text-ink/50">STEP {index}</div>
          <h3 className="text-[15px] font-semibold">{view.title}</h3>
        </div>
        <div className="text-right">
          <Pill tone={view.verdict.tone} size="lg">
            {view.verdict.label}
          </Pill>
          <div className="mt-1 max-w-xs text-xs text-ink/65">{view.verdict.detail}</div>
        </div>
      </div>
      <div className="space-y-4 px-4 py-4">
        <p className="max-w-3xl text-sm leading-relaxed text-ink/80">{view.narrative}</p>
        {view.checks && (
          <div>
            <Label>Gateway checks</Label>
            <div className="mt-1">
              <Checks checks={view.checks} />
            </div>
          </div>
        )}
        {view.budget && (
          <div>
            <Label>Feeder F-07 budget · export decrease</Label>
            <div className="mt-2">
              <BudgetDelta before={view.budget.before} after={view.budget.after} />
            </div>
            {view.budget.discom && (
              <>
                <div className="mt-4">
                  <Label>DISCOM North circle · shared by all feeders</Label>
                </div>
                <div className="mt-2">
                  <BudgetDelta before={view.budget.discom.before} after={view.budget.discom.after} />
                </div>
              </>
            )}
          </div>
        )}
        {view.evidence && (
          <div>
            <Label>Evidence</Label>
            <div className="mt-2">
              <EvidenceBars ev={view.evidence} alert={view.verdict.tone === 'alert'} />
            </div>
          </div>
        )}
        {view.facts && (
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-3">
            {view.facts.map((f) => (
              <div key={f.k} className="border-l-2 border-ink/15 pl-3">
                <dt className="text-xs text-ink/60">{f.k}</dt>
                <dd className={cx('font-mono text-sm', f.tone === 'alert' && 'font-medium text-ink')}>
                  {f.tone === 'alert' && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-signal align-middle" />}
                  {f.v}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {view.payloads && view.payloads.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer text-xs font-medium text-ink/70 hover:text-ink">
              Show signed payloads
            </summary>
            <div className="mt-2 grid gap-3 md:grid-cols-2">
              {view.payloads.map((p) => (
                <div key={p.label}>
                  <div className="mb-1 text-xs text-ink/60">{p.label}</div>
                  <Json value={p.json} />
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </Card>
  )
}
