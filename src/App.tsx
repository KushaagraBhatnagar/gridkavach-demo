import { BookOpen, FlaskConical, ListChecks, ScrollText, ShieldCheck, Terminal, X } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { ledger } from './engine/ledger'
import { FEEDER } from './engine/model'
import { ROLES, keyFingerprint } from './engine/protocol'
import { cx } from './components/ui'
import { ConsoleView } from './views/ConsoleView'
import { LabView } from './views/LabView'
import { LedgerView } from './views/LedgerView'
import { ModelView } from './views/ModelView'
import { ScenariosView } from './views/ScenariosView'

type Tab = 'lab' | 'scenarios' | 'console' | 'ledger' | 'model'

const TABS: { id: Tab; label: string; icon: typeof ShieldCheck }[] = [
  { id: 'lab', label: 'Evidence Budget', icon: FlaskConical },
  { id: 'scenarios', label: 'Scenarios', icon: ListChecks },
  { id: 'console', label: 'Command Console', icon: Terminal },
  { id: 'ledger', label: 'Audit Ledger', icon: ScrollText },
  { id: 'model', label: 'How it works', icon: BookOpen },
]

let seeded = false
function seedLedger() {
  if (seeded) return
  seeded = true
  ROLES.forEach((r) => ledger.append('Registry', 'KEY REGISTERED', `${r.name} · ${keyFingerprint(r.id)}`))
}

const TOUR_KEY = 'gridkavach-tour-dismissed'

/** Three-step guide for first-time visitors; dismissed once, remembered in this browser. */
function Walkthrough({ onGo }: { onGo: (t: Tab) => void }) {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(TOUR_KEY) !== '1'
    } catch {
      return true
    }
  })
  if (!open) return null
  const close = () => {
    try {
      localStorage.setItem(TOUR_KEY, '1')
    } catch {
      /* storage unavailable: hide for this visit only */
    }
    setOpen(false)
  }
  const steps: { n: number; text: string; go?: Tab; cta?: string }[] = [
    { n: 1, text: 'Press Play simulation below. One minute, one attack, two outcomes.' },
    { n: 2, text: 'Run each attack step by step, with live signatures.', go: 'scenarios', cta: 'Scenarios' },
    { n: 3, text: 'Send your own commands and attacks, then verify the tamper-evident log.', go: 'console', cta: 'Command Console' },
  ]
  return (
    <div className="mb-6 rounded-md border border-ink/15 px-4 py-3" role="note" aria-label="How to use this demo">
      <div className="flex items-start justify-between gap-4">
        <div className="text-[13px] font-semibold">New here? Three steps, about five minutes.</div>
        <button onClick={close} className="text-ink/50 hover:text-ink" aria-label="Dismiss guide">
          <X size={16} />
        </button>
      </div>
      <ol className="mt-2 grid gap-3 md:grid-cols-3">
        {steps.map((s) => (
          <li key={s.n} className="flex gap-2.5 text-[13px] text-ink/75">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm bg-ink font-mono text-[11px] text-white">
              {s.n}
            </span>
            <span>
              {s.text}{' '}
              {s.go && (
                <button onClick={() => onGo(s.go!)} className="font-medium text-ink underline decoration-signal decoration-2 underline-offset-2">
                  {s.cta}
                </button>
              )}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function App() {
  const [tab, setTab] = useState<Tab>(() => {
    const h = location.hash.slice(1) as Tab
    return TABS.some((t) => t.id === h) ? h : 'lab'
  })
  const entries = useSyncExternalStore(ledger.subscribe, ledger.getSnapshot)

  useEffect(seedLedger, [])
  useEffect(() => {
    const onHash = () => {
      const h = location.hash.slice(1) as Tab
      if (TABS.some((t) => t.id === h)) setTab(h)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    history.replaceState(null, '', `#${tab}`)
    window.scrollTo({ top: 0 })
  }, [tab])

  return (
    <div className="min-h-screen">
      <header className="border-b border-ink/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-ink text-signal">
              <ShieldCheck size={20} strokeWidth={2.2} />
            </span>
            <div>
              <div className="text-[17px] font-semibold leading-tight">GridKavach</div>
              <div className="text-xs text-ink/60">Secure Every Command. Verify Every Outcome.</div>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs text-ink/60">
            <span className="hidden font-mono sm:inline">
              {FEEDER.name} · {FEEDER.substation}
            </span>
            <span className="rounded-sm border border-ink/20 px-2 py-1 font-mono">Simulated · Round 1 prototype</span>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-6" aria-label="Sections">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = t.id === tab
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex items-center gap-2 whitespace-nowrap border-b-2 px-3 pb-3 pt-1 text-[13px] font-medium transition-colors',
                  active ? 'border-signal text-ink' : 'border-transparent text-ink/55 hover:text-ink',
                )}
              >
                <Icon size={15} />
                {t.label}
                {t.id === 'ledger' && (
                  <span className="rounded-sm bg-ink/8 px-1.5 font-mono text-[10.5px] text-ink/70">{entries.length}</span>
                )}
              </button>
            )
          })}
        </nav>
      </header>

      {tab === 'lab' && (
        <div className="border-b border-ink/10 bg-ink text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
            <p className="max-w-3xl text-[15px] leading-relaxed text-white/90">
              What if a solar inverter receives a perfectly valid command, reports successful execution, but the physical grid
              tells a different story?
            </p>
            <div className="font-mono text-xs text-white/70">
              <span className="text-signal">Trisakshi Framework</span> · Command · Grid · Meter
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-6 py-8">
        {tab === 'lab' && <Walkthrough onGo={setTab} />}
        {tab === 'lab' && <LabView />}
        {tab === 'scenarios' && <ScenariosView onOpenLab={() => setTab('lab')} />}
        {tab === 'console' && <ConsoleView />}
        {tab === 'ledger' && <LedgerView />}
        {tab === 'model' && <ModelView />}
      </main>

      <footer className="border-t border-ink/10">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-6 py-5 text-xs text-ink/55">
          <span>GridKavach · HackZ&apos;26 · Critical Infrastructure, Energy &amp; Grid Security</span>
          <span>Ed25519 and SHA-256 computed live. Grid data is simulated.</span>
        </div>
      </footer>
    </div>
  )
}
