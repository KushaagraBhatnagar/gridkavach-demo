import { BookOpen, CircleHelp, FlaskConical, Home, ListChecks, PlayCircle, ScrollText, ShieldCheck, Terminal } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import { GuidedTour, startTour } from './components/GuidedTour'
import { cx } from './components/ui'
import { ledger } from './engine/ledger'
import { ROLES, keyFingerprint } from './engine/protocol'
import { TABS, type Tab, demo, goTo, useDemo } from './state/demo'
import { ConsoleView } from './views/ConsoleView'
import { LabView } from './views/LabView'
import { LedgerView } from './views/LedgerView'
import { ModelView } from './views/ModelView'
import { OverviewView } from './views/OverviewView'
import { ScenariosView } from './views/ScenariosView'

const ICONS: Record<Tab, typeof ShieldCheck> = {
  overview: Home,
  lab: FlaskConical,
  scenarios: ListChecks,
  console: Terminal,
  ledger: ScrollText,
  model: BookOpen,
}

const SOURCE: Record<Tab, string> = {
  overview: 'Overview',
  lab: 'Interactive Demo',
  scenarios: 'Security Scenarios',
  console: 'Command Console',
  ledger: 'Audit Ledger',
  model: 'How It Works',
}

let seeded = false
function seedLedger() {
  if (seeded) return
  seeded = true
  ledger.setSource('Setup')
  ROLES.forEach((r) => ledger.append('Registry', 'KEY REGISTERED', `${r.name} · ${keyFingerprint(r.id)}`))
}

const tabFromHash = (): Tab => {
  const h = location.hash.slice(1)
  return TABS.find((t) => t.id === h)?.id ?? 'overview'
}

export default function App() {
  const tab = useDemo((s) => s.tab)
  const entries = useSyncExternalStore(ledger.subscribe, ledger.getSnapshot)

  useEffect(() => {
    seedLedger()
    demo.set({ tab: tabFromHash() })
    const onHash = () => demo.set({ tab: tabFromHash() })
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    if (tab !== 'scenarios') ledger.setSource(SOURCE[tab])
    document.title = `${SOURCE[tab]} · GridKavach`
  }, [tab])

  return (
    <div className="min-h-screen bg-page">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="border-b border-ink/10 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button onClick={() => goTo('overview')} className="flex items-center gap-3 text-left" aria-label="GridKavach, go to Overview">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-ink text-signal">
              <ShieldCheck size={22} strokeWidth={2.2} aria-hidden />
            </span>
            <span>
              <span className="block text-[18px] font-semibold leading-tight">GridKavach</span>
              <span className="block text-sm text-ink/65">Secure Every Command. Verify Every Outcome.</span>
            </span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden rounded-md border border-ink/20 px-2.5 py-1.5 font-mono text-xs text-ink/70 sm:inline">
              Simulated · Round 1 prototype
            </span>
            <button
              onClick={() => goTo('model', 'glossary')}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-[15px] text-ink/75 hover:text-ink"
              aria-label="Open glossary"
            >
              <CircleHelp size={17} aria-hidden /> <span className="hidden sm:inline">Glossary</span>
            </button>
            <button
              onClick={startTour}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-ink px-4 text-[15px] font-medium text-white hover:bg-ink/90"
            >
              <PlayCircle size={17} aria-hidden /> Start Guided Demo
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6" aria-label="Sections">
          {TABS.map((t) => {
            const Icon = ICONS[t.id]
            const active = t.id === tab
            return (
              <a
                key={t.id}
                href={`#${t.id}`}
                onClick={(e) => {
                  e.preventDefault()
                  goTo(t.id)
                }}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex min-h-11 items-center gap-2 whitespace-nowrap border-b-[3px] px-3 text-[15px] font-medium transition-colors duration-150',
                  active ? 'border-signal text-ink' : 'border-transparent text-ink/60 hover:text-ink',
                )}
              >
                <Icon size={16} aria-hidden />
                {t.label}
                {t.id === 'ledger' && (
                  <span className="rounded bg-ink/8 px-1.5 font-mono text-[11px] text-ink/70" aria-label={`${entries.length} entries`}>
                    {entries.length}
                  </span>
                )}
              </a>
            )
          })}
        </nav>
      </header>

      <main id="main" key={tab} className="tab-in mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {tab === 'overview' && <OverviewView />}
        {tab === 'lab' && <LabView />}
        {tab === 'scenarios' && <ScenariosView />}
        {tab === 'console' && <ConsoleView />}
        {tab === 'ledger' && <LedgerView />}
        {tab === 'model' && <ModelView />}
      </main>

      <footer className="border-t border-ink/10 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-4 py-5 text-sm text-ink/60 sm:px-6">
          <span>GridKavach · Team InnoVerse · HackZ&apos;26 · Critical Infrastructure, Energy &amp; Grid Security</span>
          <span>Ed25519 and SHA-256 computed live in your browser. Grid data is simulated.</span>
        </div>
      </footer>

      <GuidedTour />
    </div>
  )
}
