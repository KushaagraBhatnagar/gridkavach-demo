import { FilePenLine, Link2, Link2Off, ShieldCheck } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { short } from '../engine/crypto'
import { type ChainCheck, ledger } from '../engine/ledger'
import { Button, Card, Pill, cx } from '../components/ui'

export function LedgerView() {
  const entries = useSyncExternalStore(ledger.subscribe, ledger.getSnapshot)
  const [check, setCheck] = useState<ChainCheck | null>(null)
  const [tamperedSeq, setTamperedSeq] = useState<number | null>(null)

  const verify = async () => setCheck(await ledger.verify())

  const tamper = () => {
    const target = entries.find((e) => e.event === 'HOLD' || e.event === 'REJECTED' || e.event === 'DISCREPANT') ?? entries[1]
    if (!target) return
    ledger.tamper(target.seq, target.detail.replace(/HOLD|REJECTED|DISCREPANT|·.*$/, '· executed normally'))
    setTamperedSeq(target.seq)
    setCheck(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Tamper-evident decision log</h2>
          <p className="mt-1 max-w-3xl text-sm text-ink/70">
            Every decision from the other tabs lands here. Each entry stores the SHA-256 of the previous one, so a quiet edit to
            any past entry breaks the chain from that point on. In deployment, the daily head hash is co-signed off-system.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={tamper} disabled={entries.length < 2}>
            <FilePenLine size={14} /> Simulate insider edit
          </Button>
          <Button onClick={verify} disabled={!entries.length}>
            <ShieldCheck size={14} /> Verify chain
          </Button>
        </div>
      </div>

      {check && (
        <div
          className={cx(
            'rise flex items-center gap-3 rounded-md border px-4 py-3 text-sm',
            check.ok ? 'border-ink bg-ink text-white' : 'border-signal bg-signal/15',
          )}
        >
          {check.ok ? <Link2 size={18} /> : <Link2Off size={18} />}
          {check.ok
            ? `All ${check.checked} entries verified. Every link matches.`
            : `Chain broken at entry #${check.brokenAt}. The record was altered after it was written.`}
        </div>
      )}

      <Card pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="border-b border-ink/10 text-[11px] uppercase tracking-[0.08em] text-ink/55">
              <tr>
                <th className="px-4 py-2 font-medium">#</th>
                <th className="px-4 py-2 font-medium">Time</th>
                <th className="px-4 py-2 font-medium">Actor</th>
                <th className="px-4 py-2 font-medium">Decision</th>
                <th className="px-4 py-2 font-medium">Detail</th>
                <th className="px-4 py-2 font-medium">Prev hash</th>
                <th className="px-4 py-2 font-medium">Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/8">
              {entries.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink/55">
                    Nothing logged yet. Run a scenario or send a command.
                  </td>
                </tr>
              )}
              {[...entries].reverse().map((e) => {
                const broken = check && !check.ok && check.brokenAt !== undefined && e.seq >= check.brokenAt
                return (
                  <tr key={e.seq} className={cx(broken && 'bg-signal/10', tamperedSeq === e.seq && 'outline outline-1 outline-signal')}>
                    <td className="px-4 py-2 font-mono text-ink/60">{e.seq}</td>
                    <td className="px-4 py-2 font-mono text-xs text-ink/60">{e.ts.slice(11, 19)}</td>
                    <td className="px-4 py-2">{e.actor}</td>
                    <td className="px-4 py-2">
                      <Pill tone={/FORWARDED|ISSUED|MATCHED|REGISTERED|CONSISTENT/.test(e.event) ? 'ok' : /PENDING|NOT|NORMAL|NO |LAPSED/.test(e.event) ? 'neutral' : 'alert'}>
                        {e.event}
                      </Pill>
                    </td>
                    <td className="max-w-[340px] px-4 py-2 text-ink/80">{e.detail}</td>
                    <td className="px-4 py-2 font-mono text-xs text-ink/50">{short(e.prevHash)}</td>
                    <td className="px-4 py-2 font-mono text-xs">{short(e.hash)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
