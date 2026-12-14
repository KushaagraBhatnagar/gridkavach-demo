import { ChevronDown, FilePenLine, Link2, Link2Off, Search, ShieldCheck } from 'lucide-react'
import { Fragment, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { short } from '../engine/crypto'
import { type ChainCheck, type LedgerEntry, ledger } from '../engine/ledger'
import { Button, Card, CopyButton, Pill, cx } from '../components/ui'
import type { Tone } from '../engine/scenarios'
import { useDemo } from '../state/demo'

const toneOf = (event: string): Tone =>
  /FORWARDED|ISSUED|MATCHED|REGISTERED|CONSISTENT/.test(event) ? 'ok' : /PENDING|NOT |NORMAL|NO |LAPSED|LOADED|DRAFTED/.test(event) ? 'neutral' : 'alert'

const TONE_FILTER: { id: 'all' | Tone; label: string }[] = [
  { id: 'all', label: 'All decisions' },
  { id: 'ok', label: 'Allowed / verified' },
  { id: 'alert', label: 'Held / rejected / discrepant' },
  { id: 'neutral', label: 'Pending / informational' },
]

/** Plain-English description of an entry for non-technical readers. */
function describe(e: LedgerEntry) {
  const t = toneOf(e.event)
  const who = e.actor === 'Gateway' ? 'The gateway' : e.actor === 'Grid Authority' ? 'The Grid Authority' : e.actor === 'Reconcile' ? 'Meter reconciliation' : e.actor
  if (e.event === 'KEY REGISTERED') return `${who} registered a public key.`
  if (t === 'ok') return `${who} allowed or verified this step.`
  if (t === 'alert') return `${who} blocked, held or flagged this step.`
  return `${who} recorded a pending or informational result.`
}

export function LedgerView() {
  const entries = useSyncExternalStore(ledger.subscribe, ledger.getSnapshot)
  const verifyRequest = useDemo((s) => s.verifyRequest)
  const [check, setCheck] = useState<ChainCheck | null>(null)
  const [tamperedSeq, setTamperedSeq] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const [tone, setTone] = useState<'all' | Tone>('all')
  const initialSource = useDemo((s) => s.ledgerSource)
  const [source, setSource] = useState(initialSource)
  const [actor, setActor] = useState('all')
  const [open, setOpen] = useState<number | null>(null)

  const verify = async () => setCheck(await ledger.verify())

  useEffect(() => {
    if (verifyRequest > 0) void verify()
  }, [verifyRequest])

  const tamper = () => {
    const target = entries.find((e) => toneOf(e.event) === 'alert') ?? entries[1]
    if (!target) return
    ledger.tamper(target.seq, `${target.detail.split(' · ')[0]} · executed normally`)
    setTamperedSeq(target.seq)
    setCheck(null)
  }

  const sources = useMemo(() => [...new Set(entries.map((e) => e.source))], [entries])
  const actors = useMemo(() => [...new Set(entries.map((e) => e.actor))], [entries])
  const rows = [...entries]
    .reverse()
    .filter((e) => tone === 'all' || toneOf(e.event) === tone)
    .filter((e) => source === 'all' || e.source === source)
    .filter((e) => actor === 'all' || e.actor === actor)
    .filter((e) => !q || `${e.seq} ${e.actor} ${e.event} ${e.detail} ${e.source}`.toLowerCase().includes(q.toLowerCase()))

  const broken = check && !check.ok ? check.brokenAt : undefined

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold">Audit Ledger</h1>
          <p className="mt-1 max-w-3xl text-[16px] text-ink/75">
            Every decision from the other sections lands here. Each entry stores the SHA-256 hash of the previous one, so quietly editing
            any past entry breaks every link after it. In deployment, the daily head hash would be co-signed outside this system.
          </p>
        </div>
        <div id="ledger-actions" className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={tamper} disabled={entries.length < 2}>
            <FilePenLine size={15} aria-hidden /> Simulate insider edit
          </Button>
          <Button onClick={verify} disabled={!entries.length}>
            <ShieldCheck size={15} aria-hidden /> Verify chain
          </Button>
        </div>
      </header>

      <div role="status" aria-live="polite">
        {check && (
          <div
            className={cx(
              'rise flex items-start gap-3 rounded-lg border px-5 py-4 text-[15px]',
              check.ok ? 'border-ink bg-ink text-white' : 'border-signal bg-signal/15',
            )}
          >
            {check.ok ? <Link2 size={20} aria-hidden /> : <Link2Off size={20} aria-hidden />}
            <div>
              <div className="font-semibold">{check.ok ? 'Chain intact' : 'Chain broken'}</div>
              {check.ok
                ? `All ${check.checked} entries verified. Every link matches.`
                : `Entry #${check.brokenAt} was changed after it was written, so every later link no longer matches. The highlighted rows below cannot be trusted.`}
            </div>
          </div>
        )}
        {!check && (
          <p className="text-sm text-ink/60">Chain integrity has not been checked yet. Press Verify chain.</p>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1">
          <span className="text-sm font-medium text-ink/70">Search</span>
          <span className="relative">
            <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/45" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Operation, event or detail"
              className="min-h-11 w-full rounded-md border border-ink/20 bg-white pl-9 pr-3 text-[15px]"
            />
          </span>
        </label>
        <Select label="Decision" value={tone} onChange={(v) => setTone(v as 'all' | Tone)} options={TONE_FILTER.map((t) => [t.id, t.label])} />
        <Select label="Where" value={source} onChange={setSource} options={[['all', 'All sections'], ...sources.map((s) => [s, s] as [string, string])]} />
        <Select label="Event type" value={actor} onChange={setActor} options={[['all', 'All actors'], ...actors.map((a) => [a, a] as [string, string])]} />
      </div>

      <Card pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[15px]">
            <caption className="sr-only">Hash-chained decision log, newest first</caption>
            <thead className="border-b border-ink/10 text-xs uppercase tracking-[0.08em] text-ink/60">
              <tr>
                <th className="px-4 py-3 font-semibold">#</th>
                <th className="px-4 py-3 font-semibold">Time</th>
                <th className="px-4 py-3 font-semibold">Where</th>
                <th className="px-4 py-3 font-semibold">Decision</th>
                <th className="px-4 py-3 font-semibold">What happened</th>
                <th className="px-4 py-3 font-semibold">Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/8">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-ink/60">
                    {entries.length ? 'No entries match these filters.' : 'Nothing logged yet. Run the demo, a scenario or send a command.'}
                  </td>
                </tr>
              )}
              {rows.map((e) => {
                const bad = broken !== undefined && e.seq >= broken
                const isOpen = open === e.seq
                return (
                  <Fragment key={e.seq}>
                    <tr className={cx(bad && 'bg-signal/12', tamperedSeq === e.seq && 'outline outline-2 -outline-offset-2 outline-signal')}>
                      <td className="px-4 py-3 font-mono text-ink/65">{e.seq}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-sm text-ink/65">
                        {new Date(e.ts).toLocaleTimeString('en-IN', { hour12: false })}
                      </td>
                      <td className="px-4 py-3 text-sm text-ink/75">{e.source}</td>
                      <td className="px-4 py-3">
                        <Pill tone={toneOf(e.event)}>{e.event}</Pill>
                        {bad && <div className="mt-1 text-xs font-medium">{e.seq === broken ? 'Altered entry' : 'Link no longer matches'}</div>}
                      </td>
                      <td className="max-w-[380px] px-4 py-3">
                        <div className="text-ink/85">{e.detail}</div>
                        <div className="text-sm text-ink/55">
                          {e.actor} · {describe(e)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setOpen(isOpen ? null : e.seq)}
                          aria-expanded={isOpen}
                          className="inline-flex min-h-10 items-center gap-1 font-mono text-sm text-ink/80 hover:text-ink"
                        >
                          {short(e.hash)} <ChevronDown size={14} aria-hidden className={cx('transition-transform', isOpen && 'rotate-180')} />
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className={cx(bad && 'bg-signal/12')}>
                        <td colSpan={6} className="px-4 pb-4">
                          <dl className="grid gap-2 rounded-md bg-ink/[0.04] p-3 font-mono text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <dt className="text-ink/55">Hash</dt>
                              <dd className="break-all">{e.hash}</dd>
                              <CopyButton text={e.hash} label="Copy hash" />
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <dt className="text-ink/55">Previous hash</dt>
                              <dd className="break-all">{e.prevHash}</dd>
                            </div>
                            <div className="text-ink/55">Timestamp {e.ts}</div>
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-sm font-medium text-ink/70">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-h-11 rounded-md border border-ink/20 bg-white px-3 text-[15px]">
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  )
}
