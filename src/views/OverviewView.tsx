import { ArrowRight, Cloud, Cpu, Gauge, KeyRound, Play, Router, Scale, ShieldCheck, Sun } from 'lucide-react'
import { useState } from 'react'
import { startTour } from '../components/GuidedTour'
import { AnimatedNumber, Button, Label, cx } from '../components/ui'
import { LAB, fmt } from '../engine/budgetLab'
import { goTo } from '../state/demo'

const FLOW = [
  { icon: Cloud, name: 'Solar management platform', note: 'Signs the command' },
  { icon: KeyRound, name: 'Independent authorization', note: 'Grid Authority issues a Grid Token' },
  { icon: Router, name: 'GridKavach gateway', note: 'Checks both signatures' },
  { icon: Sun, name: 'Solar inverters', note: 'Execute and report' },
  { icon: Gauge, name: 'Independent meter evidence', note: 'Utility feeder and DT meters' },
]

const PILLARS = [
  {
    id: 'verify',
    icon: KeyRound,
    name: 'Verify',
    witness: 'Command Sakshi',
    q: 'Who authorized the operation, and is it permitted?',
    more: 'Two separate authorities sign the same exact operation. The gateway checks both signatures, the scope, the validity window and that the token has not been used before. A stolen vendor key alone cannot move a single inverter.',
  },
  {
    id: 'contain',
    icon: Scale,
    name: 'Contain',
    witness: 'Grid Sakshi',
    q: 'Is the combined impact across the fleet within limits?',
    more: 'Every operation reserves capacity from a shared feeder and DISCOM budget, in MW. Unproven groups are charged their worst case. Many small, locally safe commands cannot add up to an unsafe total.',
  },
  {
    id: 'reconcile',
    icon: Gauge,
    name: 'Reconcile',
    witness: 'Meter Sakshi',
    q: 'Do independent measurements agree with what devices reported?',
    more: 'Utility-owned feeder and DT meters, outside the vendor chain, confirm or contradict device reports. A contradiction charges the real impact and freezes the vendor and firmware group.',
  },
]

export function OverviewView() {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className="space-y-12">
      <section id="ov-hero" className="grid gap-8 pt-2 lg:grid-cols-[1.15fr_1fr] lg:items-center">
        <div>
          <Label>Rooftop solar inverter fleets · distribution feeders</Label>
          <h1 className="mt-2 text-[34px] font-semibold leading-[1.15] sm:text-[40px]">
            What if a trusted solar command causes an unexpected grid impact?
          </h1>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-ink/80">
            GridKavach independently authorizes remote solar operations, limits their combined impact and verifies what actually happened
            using electrical measurements.
          </p>
          <p className="mt-3 max-w-xl text-[15px] text-ink/65">
            A valid signature only proves who sent a command. It cannot tell you how much the grid can take, or whether the inverters did
            what they reported.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={() => goTo('lab')} className="px-5 text-[16px]">
              <Play size={16} aria-hidden /> Start Interactive Demo
            </Button>
            <Button variant="ghost" onClick={() => goTo('model')}>
              Explore How It Works <ArrowRight size={16} aria-hidden />
            </Button>
            <Button variant="quiet" onClick={startTour}>
              Take the 90-second guided demo
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-ink/15 bg-white p-6 shadow-[0_1px_2px_rgba(15,42,61,0.06)]">
          <Label>Impact preview · from the simulation engine</Label>
          <div className="mt-3 grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-ink/65">Static cap · actual impact</div>
              <div className="mt-1 inline-block rounded bg-signal px-2 font-mono text-3xl">{fmt(LAB.staticActual)} MW</div>
            </div>
            <div>
              <div className="text-sm text-ink/65">GridKavach · actual impact</div>
              <div className="mt-1 font-mono text-3xl">{fmt(LAB.gridkavachActual)} MW</div>
            </div>
          </div>
          <div className="mt-5 border-t border-ink/10 pt-4">
            <div className="font-mono text-4xl font-medium">
              <AnimatedNumber value={LAB.reductionPct} digits={1} suffix="%" />
            </div>
            <div className="text-[15px] text-ink/80">lower simulated impact, (static − GridKavach) ÷ static</div>
          </div>
          <p className="mt-3 text-sm text-ink/60">Illustrative simulation result, deceptive firmware scenario. Not real-world performance.</p>
        </div>
      </section>

      <section aria-labelledby="ov-flow">
        <h2 id="ov-flow" className="text-xl font-semibold">
          How a command travels
        </h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {FLOW.map((n, k) => (
            <li key={n.name} className="relative rounded-lg border border-ink/12 bg-white p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-ink text-white">
                  <n.icon size={16} aria-hidden />
                </span>
                <span className="font-mono text-xs text-ink/55">{k + 1}</span>
              </div>
              <div className="mt-2 text-[15px] font-semibold">{n.name}</div>
              <div className="text-sm text-ink/65">{n.note}</div>
              {k < FLOW.length - 1 && (
                <ArrowRight size={16} aria-hidden className="absolute -right-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white text-ink/50 lg:block" />
              )}
            </li>
          ))}
        </ol>
        <p className="mt-3 flex items-center gap-2 text-[15px] text-ink/70">
          <Cpu size={16} aria-hidden /> Meter evidence flows back to GridKavach, which updates the safety budget and freezes any group
          whose reports the grid contradicts.
        </p>
      </section>

      <section id="ov-pillars" aria-labelledby="ov-pillars-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="ov-pillars-h" className="text-xl font-semibold">
            Trisakshi Framework: three independent witnesses
          </h2>
          <span className="text-sm text-ink/60">Select a pillar to expand</span>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {PILLARS.map((p) => {
            const isOpen = open === p.id
            return (
              <button
                key={p.id}
                onClick={() => setOpen(isOpen ? null : p.id)}
                aria-expanded={isOpen}
                className={cx(
                  'rounded-lg border bg-white p-5 text-left transition-shadow duration-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-signal',
                  isOpen ? 'border-ink' : 'border-ink/12',
                )}
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-ink text-white">
                    <p.icon size={18} aria-hidden />
                  </span>
                  <span className="text-lg font-semibold">{p.name}</span>
                  <span className="ml-auto font-mono text-[11px] uppercase tracking-wider text-ink/55">{p.witness}</span>
                </div>
                <p className="mt-3 text-[15px] font-medium">{p.q}</p>
                {isOpen && <p className="rise mt-2 text-[15px] leading-relaxed text-ink/75">{p.more}</p>}
                {!isOpen && <span className="mt-2 inline-block text-sm text-ink/60">Read more</span>}
              </button>
            )
          })}
        </div>
        <div className="mt-6 flex items-center gap-3 rounded-lg bg-ink px-5 py-4 text-white">
          <ShieldCheck size={20} className="text-signal" aria-hidden />
          <p className="text-[16px]">
            <span className="font-semibold">Secure Every Command. Verify Every Outcome.</span>{' '}
            <span className="text-white/75">A browser prototype by team InnoVerse for HackZ&apos;26.</span>
          </p>
        </div>
      </section>
    </div>
  )
}
