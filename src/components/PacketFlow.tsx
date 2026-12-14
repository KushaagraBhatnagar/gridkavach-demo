import { Cloud, KeyRound, Link2, Router, Sun, XCircle } from 'lucide-react'
import { cx } from './ui'

export type FlowStop = 'none' | 'grid' | 'gateway'

const NODES = [
  { id: 'ca', name: 'Command Authority', icon: Cloud },
  { id: 'ga', name: 'Grid Authority', icon: KeyRound },
  { id: 'gw', name: 'Gateway', icon: Router },
  { id: 'inv', name: 'Inverters', icon: Sun },
] as const

/**
 * Animated path of one command. Nodes light up in order; an attack stops at
 * the exact step that rejected it. On success the two keys lock together at the gateway.
 */
export function PacketFlow({ stop, skippedGrid, reason, runKey }: { stop: FlowStop; skippedGrid?: boolean; reason: string; runKey: string | number }) {
  const stopIdx = stop === 'grid' ? 1 : stop === 'gateway' ? 2 : 4
  const ok = stop === 'none'
  return (
    <div key={runKey} role="img" aria-label={ok ? 'Command passed all four stages and reached the inverters' : `Command stopped at ${stop === 'grid' ? 'the Grid Authority' : 'the gateway'}: ${reason}`}>
      <ol className="flex items-stretch gap-1.5 overflow-x-auto">
        {NODES.map((n, k) => {
          const reached = k <= Math.min(stopIdx, 3)
          const failedHere = !ok && k === stopIdx
          const skipped = skippedGrid && k === 1
          return (
            <li key={n.id} className="flex min-w-[112px] flex-1 items-center gap-1.5">
              <div
                className={cx(
                  'flow-node flex-1 rounded-md border-2 px-3 py-2.5',
                  failedHere ? 'border-signal bg-signal text-ink' : reached && !skipped ? 'border-ink bg-ink text-white' : 'border-dashed border-ink/25 bg-white text-ink/50',
                )}
                style={{ animationDelay: `${k * 180}ms` }}
              >
                <div className="flex items-center justify-between">
                  <n.icon size={16} aria-hidden />
                  {failedHere && <XCircle size={16} aria-hidden />}
                  {ok && k === 2 && (
                    <span className="flex items-center gap-0.5" title="Command key and Grid key locked together">
                      <KeyRound size={13} aria-hidden />
                      <Link2 size={13} aria-hidden />
                      <KeyRound size={13} aria-hidden />
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[13px] font-medium leading-tight">{n.name}</div>
                <div className={cx('text-[11px]', failedHere || (reached && !skipped) ? 'opacity-80' : '')}>
                  {failedHere ? 'Stopped here' : skipped ? 'Not asked (forged)' : reached ? (k === 3 ? 'Executed' : 'Passed') : 'Not reached'}
                </div>
              </div>
              {k < NODES.length - 1 && <span aria-hidden className={cx('h-0.5 w-3 shrink-0', k < stopIdx ? 'bg-ink' : 'bg-ink/20')} />}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
