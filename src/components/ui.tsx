import { CheckCircle2, MinusCircle, XCircle } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { Check } from '../engine/protocol'
import type { Tone } from '../engine/scenarios'

export const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ')

export function Card({
  title,
  icon,
  action,
  children,
  className,
  pad = true,
}: {
  title?: ReactNode
  icon?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  pad?: boolean
}) {
  return (
    <section className={cx('rounded-md border border-ink/12 bg-white', className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-2.5">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold tracking-wide text-ink">
            {icon && <span className="text-ink/70">{icon}</span>}
            {title}
          </h3>
          {action}
        </header>
      )}
      <div className={pad ? 'p-4' : undefined}>{children}</div>
    </section>
  )
}

const toneClass: Record<Tone, string> = {
  ok: 'bg-ink text-white border-ink',
  alert: 'bg-signal text-ink border-signal',
  neutral: 'bg-white text-ink border-ink/40 border-dashed',
}

export function Pill({ tone, children, size = 'sm' }: { tone: Tone; children: ReactNode; size?: 'sm' | 'lg' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm border font-mono font-medium uppercase tracking-wider',
        size === 'lg' ? 'px-2.5 py-1 text-xs' : 'px-1.5 py-0.5 text-[10.5px]',
        toneClass[tone],
      )}
    >
      {children}
    </span>
  )
}

export function Button({
  variant = 'primary',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'quiet' }) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-sm px-3 py-1.5 text-[13px] font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal',
        'disabled:cursor-not-allowed disabled:opacity-40',
        variant === 'primary' && 'bg-ink text-white hover:bg-ink/90',
        variant === 'ghost' && 'border border-ink/20 bg-white text-ink hover:border-ink/50',
        variant === 'quiet' && 'text-ink/70 hover:text-ink',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink/55">{children}</div>
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className={cx('mt-1 font-mono text-xl font-medium', tone === 'alert' && 'inline-block rounded-sm bg-signal px-1.5')}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink/60">{sub}</div>}
    </div>
  )
}

export function Checks({ checks }: { checks: Check[] }) {
  return (
    <ol className="divide-y divide-ink/8">
      {checks.map((c, i) => (
        <li key={c.label} className="flex items-start gap-3 py-2">
          <span className="mt-0.5 w-4 shrink-0 font-mono text-[11px] text-ink/40">{i + 1}</span>
          {c.status === 'pass' && <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-ink" aria-label="pass" />}
          {c.status === 'fail' && <XCircle size={16} className="mt-0.5 shrink-0 text-signal" aria-label="fail" />}
          {c.status === 'skip' && <MinusCircle size={16} className="mt-0.5 shrink-0 text-ink/25" aria-label="not evaluated" />}
          <div className="min-w-0">
            <div className={cx('text-[13px] font-medium', c.status === 'skip' && 'text-ink/40')}>{c.label}</div>
            {c.status !== 'skip' && <div className="text-xs text-ink/60">{c.detail}</div>}
          </div>
        </li>
      ))}
    </ol>
  )
}

export function Json({ value }: { value: unknown }) {
  return (
    <pre className="max-h-64 overflow-auto rounded-sm bg-ink/[0.04] p-3 font-mono text-[11.5px] leading-relaxed text-ink/80">
      {JSON.stringify(value, null, 2)}
    </pre>
  )
}
