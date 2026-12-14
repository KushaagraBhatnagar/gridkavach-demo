import { Lock, Pause, Sun, Zap } from 'lucide-react'
import type { GroupState } from '../engine/budgetLab'
import { COHORTS } from '../engine/model'
import { cx } from './ui'

const STATE: Record<GroupState, { label: string; desc: string; cls: string; Icon: typeof Sun }> = {
  normal: { label: 'Normal', desc: 'Exporting as usual', cls: 'border-ink/30 bg-white text-ink', Icon: Sun },
  curtailed: { label: 'Curtailed', desc: 'Command executed', cls: 'border-ink bg-ink text-white', Icon: Zap },
  held: { label: 'Held', desc: 'Waiting for evidence', cls: 'border-signal border-dashed bg-white text-ink', Icon: Pause },
  frozen: { label: 'Frozen', desc: 'Needs second key', cls: 'border-signal bg-signal text-ink', Icon: Lock },
}

/** Simple feeder diagram: blocks G1–G4 on Feeder F-07, in sync with the engine frame. */
export function FeederMap({ groups }: { groups: Record<string, GroupState> }) {
  return (
    <div role="group" aria-label="Feeder F-07 map">
      <div className="flex flex-col items-stretch gap-1 md:flex-row md:gap-2">
        <div className="flex shrink-0 items-center justify-center gap-2 rounded-md border border-ink/30 bg-ink/[0.04] px-3 py-2 text-center md:flex-col md:gap-0 md:py-0">
          <div className="font-mono text-xs font-medium">S-3</div>
          <div className="text-[11px] text-ink/60">Substation</div>
        </div>
        {COHORTS.map((c) => {
          const s = STATE[groups[c.id] ?? 'normal']
          return (
            <div key={c.id} className="flex min-w-0 flex-1 flex-col items-stretch gap-1 md:min-w-[128px] md:flex-row md:items-center md:gap-2">
              <div className="mx-auto h-3 w-0.5 shrink-0 bg-ink/40 md:mx-0 md:h-0.5 md:w-3" aria-hidden />
              <div
                className={cx('flex-1 rounded-md border-2 px-3 py-2 transition-colors duration-300', s.cls)}
                aria-label={`${c.id} ${c.area}: ${s.label}, ${s.desc}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-medium">{c.id}</span>
                  <s.Icon size={14} aria-hidden />
                </div>
                <div className="mt-0.5 text-[13px] font-medium">{s.label}</div>
                <div className={cx('text-[11px]', groups[c.id] === 'curtailed' ? 'text-white/75' : 'text-ink/65')}>
                  {c.area} · {c.vendor}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
