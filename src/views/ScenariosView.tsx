import { ArrowRight, Gauge, KeyRound, Play, RotateCcw, Scale, ScrollText, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, Checks, Expander, Json, Label, Pill, cx } from '../components/ui'
import { BudgetDelta, EvidenceBars } from '../components/viz'
import { ledger } from '../engine/ledger'
import { type Pillar, SCENARIOS, type Scenario, type StepView, newCtx } from '../engine/scenarios'
import { goTo } from '../state/demo'

const pillarIcon: Record<Pillar, typeof KeyRound> = { Verify: KeyRound, Contain: Gauge, Reconcile: Scale }

/** Per-scenario progress survives switching scenarios and leaving the tab. */
type Run = { ctx: ReturnType<typeof newCtx>; views: StepView[]; error?: string }
const runs = new Map<string, Run>()
const runOf = (id: string) => {
  if (!runs.has(id)) runs.set(id, { ctx: newCtx(), views: [] })
  return runs.get(id)!
}

export function ScenariosView() {
  const [activeId, setActiveId] = useState(SCENARIOS[0].id)
  const [, bump] = useState(0)
  const [busy, setBusy] = useState(false)
  const scenario = SCENARIOS.find((s) => s.id === activeId)!
  const run = runOf(activeId)
  const done = run.views.length >= scenario.steps.length

  const reset = () => {
    runs.set(activeId, { ctx: newCtx(), views: [] })
    bump((n) => n + 1)
  }

  const runNext = async () => {
    if (done || busy) return
    setBusy(true)
    try {
      ledger.setSource(`Scenario · ${scenario.title}`)
      const v = await scenario.steps[run.views.length].run(run.ctx)
      run.views = [...run.views, v]
      run.error = undefined
    } catch (e) {
      run.error = e instanceof Error ? e.message : 'This step could not run.'
    } finally {
      setBusy(false)
      bump((n) => n + 1)
    }
  }

  const pillars: Pillar[] = ['Verify', 'Contain', 'Reconcile']

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-[28px] font-semibold">Security Scenarios</h1>
        <p className="mt-1 max-w-3xl text-[16px] text-ink/75">
          Each scenario runs real Ed25519 signatures and the real budget engine, one step at a time. Your progress in each scenario is kept
          when you switch.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <nav aria-label="Scenarios" className="space-y-5">
          {pillars.map((p) => {
            const Icon = pillarIcon[p]
            return (
              <div key={p}>
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-ink/60">
                  <Icon size={14} aria-hidden /> {p}
                </div>
                <ul className="space-y-1">
                  {SCENARIOS.filter((s) => s.pillar === p).map((s) => {
                    const r = runs.get(s.id)
                    const n = r?.views.length ?? 0
                    return (
                      <li key={s.id}>
                        <button
                          onClick={() => setActiveId(s.id)}
                          aria-current={s.id === activeId ? 'true' : undefined}
                          className={cx(
                            'flex min-h-11 w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-[15px] transition-colors',
                            s.id === activeId ? 'border-ink bg-ink text-white' : 'border-transparent hover:border-ink/20 hover:bg-white',
                          )}
                        >
                          <span>{s.title}</span>
                          <span className={cx('font-mono text-xs', s.id === activeId ? 'text-white/75' : 'text-ink/50')}>
                            {n}/{s.steps.length}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-ink/60">
              <Sparkles size={14} aria-hidden /> Core innovation
            </div>
            <button onClick={() => goTo('lab')} className="group w-full rounded-md border border-signal bg-signal/10 px-3 py-3 text-left">
              <div className="flex items-center justify-between text-[15px] font-medium">
                Deceptive firmware vs evidence
                <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
              </div>
              <div className="mt-0.5 text-sm text-ink/70">Opens the Interactive Demo</div>
            </button>
          </div>
        </nav>

        <div className="min-w-0 space-y-4">
          <ScenarioHeader scenario={scenario} progress={run.views.length} done={done} busy={busy} onRun={runNext} onReset={reset} />

          {run.error && (
            <div role="alert" className="rounded-md border border-signal bg-signal/10 px-4 py-3 text-[15px]">
              {run.error}
            </div>
          )}

          {!run.views.length && (
            <div className="rounded-lg border border-dashed border-ink/25 bg-white px-6 py-10 text-center text-[15px] text-ink/65">
              Press <span className="font-medium text-ink">Start</span> to run the first step. Signatures and hashes are computed live in your
              browser.
            </div>
          )}

          <ol className="space-y-4">
            {run.views.map((v, i) => (
              <li key={i} className="rise">
                <StepCard index={i + 1} view={v} />
              </li>
            ))}
          </ol>

          {done && <Summary scenario={scenario} views={run.views} />}
        </div>
      </div>
    </div>
  )
}

function ScenarioHeader({
  scenario,
  progress,
  done,
  busy,
  onRun,
  onReset,
}: {
  scenario: Scenario
  progress: number
  done: boolean
  busy: boolean
  onRun: () => void
  onReset: () => void
}) {
  const next = scenario.steps[progress]
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <Label>{scenario.pillar}</Label>
          <h2 className="mt-1 text-xl font-semibold">{scenario.title}</h2>
          <p className="mt-1 text-[16px] text-ink/80">{scenario.question}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onReset} disabled={!progress}>
            <RotateCcw size={15} aria-hidden /> Reset
          </Button>
          <Button onClick={onRun} disabled={done || busy}>
            <Play size={15} aria-hidden /> {done ? 'Complete' : progress === 0 ? 'Start' : 'Next step'}
          </Button>
        </div>
      </div>
      <dl className="mt-4 grid gap-3 border-t border-ink/10 pt-4 md:grid-cols-2">
        <div>
          <dt className="text-sm font-medium text-ink/65">Control demonstrated</dt>
          <dd className="text-[15px]">{scenario.control}</dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-ink/65">Expected protective response</dt>
          <dd className="text-[15px]">{scenario.response}</dd>
        </div>
      </dl>
      <div className="mt-4">
        <div className="flex items-center justify-between text-sm text-ink/65">
          <span>{done ? 'All steps complete' : `Next: ${next?.title}`}</span>
          <span className="font-mono">
            {progress}/{scenario.steps.length}
          </span>
        </div>
        <div className="mt-1.5 flex gap-1" aria-hidden>
          {scenario.steps.map((s, k) => (
            <span key={s.title} className={cx('h-1.5 flex-1 rounded-full transition-colors duration-300', k < progress ? 'bg-ink' : 'bg-ink/12')} />
          ))}
        </div>
      </div>
    </Card>
  )
}

function Summary({ scenario, views }: { scenario: Scenario; views: StepView[] }) {
  const last = views[views.length - 1]
  const rows: [string, string][] = [
    ['What happened?', views.map((v) => v.title).join(' → ')],
    ['What did GridKavach observe?', last.verdict.detail],
    ['Which control responded?', scenario.control],
    ['Final decision', `${last.verdict.label} · ${scenario.response}`],
  ]
  return (
    <section className="rise rounded-lg border border-ink bg-white p-5" aria-label="Scenario summary">
      <h3 className="text-lg font-semibold">Summary</h3>
      <ol className="mt-3 space-y-3 border-l-2 border-ink/20 pl-4">
        {rows.map(([k, v]) => (
          <li key={k}>
            <div className="text-sm font-medium text-ink/65">{k}</div>
            <div className="text-[15px]">{v}</div>
          </li>
        ))}
        <li>
          <div className="text-sm font-medium text-ink/65">Supporting evidence</div>
          <Button variant="ghost" className="mt-1" onClick={() => goTo('ledger', undefined, `Scenario · ${scenario.title}`)}>
            <ScrollText size={15} aria-hidden /> View ledger entries for this scenario
          </Button>
        </li>
      </ol>
    </section>
  )
}

function StepCard({ index, view }: { index: number; view: StepView }) {
  return (
    <Card pad={false}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 px-5 py-3">
        <div className="min-w-0">
          <div className="font-mono text-xs text-ink/55">STEP {index}</div>
          <h3 className="text-[16px] font-semibold">{view.title}</h3>
        </div>
        <div className="max-w-sm text-right" role="status">
          <Pill tone={view.verdict.tone} size="lg">
            {view.verdict.label}
          </Pill>
          <div className="mt-1 text-sm text-ink/70">{view.verdict.detail}</div>
        </div>
      </div>
      <div className="space-y-4 px-5 py-4">
        <p className="max-w-3xl text-[15px] leading-relaxed text-ink/85">{view.narrative}</p>
        {view.facts && (
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
            {view.facts.map((f) => (
              <div key={f.k} className="border-l-2 border-ink/15 pl-3">
                <dt className="text-sm text-ink/65">{f.k}</dt>
                <dd className={cx('font-mono text-[15px]', f.tone === 'alert' && 'inline-block rounded bg-signal px-1.5')}>{f.v}</dd>
              </div>
            ))}
          </dl>
        )}
        {view.evidence && (
          <div>
            <Label>Evidence</Label>
            <div className="mt-2">
              <EvidenceBars ev={view.evidence} alert={view.verdict.tone === 'alert'} />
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
        {(view.checks || (view.payloads && view.payloads.length > 0)) && (
          <Expander label="Show technical details">
            <div className="space-y-4">
              {view.checks && (
                <div>
                  <Label>Gateway checks</Label>
                  <div className="mt-1">
                    <Checks checks={view.checks} />
                  </div>
                </div>
              )}
              {view.payloads && view.payloads.length > 0 && (
                <div className="grid gap-3 md:grid-cols-2">
                  {view.payloads.map((p) => (
                    <div key={p.label}>
                      <div className="mb-1 text-sm text-ink/65">{p.label}</div>
                      <Json value={p.json} label={p.label} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Expander>
        )}
      </div>
    </Card>
  )
}
