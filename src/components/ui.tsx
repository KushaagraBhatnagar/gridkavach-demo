import { AlertTriangle, Check, CheckCircle2, ChevronDown, Clock, Copy, MinusCircle, XCircle } from 'lucide-react'
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useRef, useState } from 'react'
import type { Check as GatewayCheck } from '../engine/protocol'
import type { Tone } from '../engine/scenarios'

export const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ')

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function Card({
  title,
  icon,
  action,
  children,
  className,
  pad = true,
  id,
}: {
  title?: ReactNode
  icon?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  pad?: boolean
  id?: string
}) {
  return (
    <section id={id} className={cx('rounded-lg border border-ink/12 bg-white shadow-[0_1px_2px_rgba(15,42,61,0.04)]', className)}>
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-5 py-3">
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            {icon && <span className="text-ink/70">{icon}</span>}
            {title}
          </h3>
          {action}
        </header>
      )}
      <div className={pad ? 'p-5' : undefined}>{children}</div>
    </section>
  )
}

const toneClass: Record<Tone, string> = {
  ok: 'bg-ink text-white border-ink',
  alert: 'bg-signal text-ink border-signal',
  neutral: 'bg-white text-ink border-ink/40 border-dashed',
}

const toneIcon: Record<Tone, typeof Check> = { ok: CheckCircle2, alert: AlertTriangle, neutral: Clock }
const toneSr: Record<Tone, string> = {
  ok: 'Status: allowed or verified.',
  alert: 'Status: needs attention.',
  neutral: 'Status: pending or informational.',
}

/** Status badge: icon + label, never colour alone. */
export function Pill({ tone, children, size = 'sm', icon = true }: { tone: Tone; children: ReactNode; size?: 'sm' | 'lg'; icon?: boolean }) {
  const Icon = toneIcon[tone]
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded border font-mono font-medium uppercase tracking-wider',
        size === 'lg' ? 'px-2.5 py-1 text-xs' : 'px-1.5 py-0.5 text-[11px]',
        toneClass[tone],
      )}
    >
      {icon && <Icon size={size === 'lg' ? 14 : 12} aria-hidden />}
      <span className="sr-only">{toneSr[tone]} </span>
      {children}
    </span>
  )
}

/** Human-readable verdict: label plus plain sentence, announced to screen readers. */
export function VerdictBadge({ tone, label, detail }: { tone: Tone; label: string; detail?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-wrap items-center gap-3">
      <Pill tone={tone} size="lg">
        {label}
      </Pill>
      {detail && <span className="text-[15px] text-ink/80">{detail}</span>}
    </div>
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
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-[15px] font-medium transition-[background-color,border-color,box-shadow,transform] duration-150',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal active:translate-y-px',
        'disabled:cursor-not-allowed disabled:opacity-40',
        variant === 'primary' && 'bg-ink text-white shadow-sm hover:bg-ink/90',
        variant === 'ghost' && 'border border-ink/20 bg-white text-ink hover:border-ink/50 hover:shadow-sm',
        variant === 'quiet' && 'text-ink/70 hover:text-ink',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Label({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <div id={id} className="text-xs font-semibold uppercase tracking-[0.08em] text-ink/60">
      {children}
    </div>
  )
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className={cx('mt-1 font-mono text-xl font-medium', tone === 'alert' && 'inline-block rounded bg-signal px-1.5')}>{value}</div>
      {sub && <div className="mt-0.5 text-sm text-ink/65">{sub}</div>}
    </div>
  )
}

/** Number that eases to its new value in 300 ms; jumps instantly with reduced motion. */
export function AnimatedNumber({ value, digits = 2, suffix = '' }: { value: number; digits?: number; suffix?: string }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    if (prefersReducedMotion()) {
      from.current = value
      setShown(value)
      return
    }
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 300)
      setShown(a + (value - a) * (1 - (1 - k) ** 3))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      from.current = value
    }
  }, [value])
  return (
    <span className="tabular-nums">
      {(Math.round(shown * 10 ** digits) / 10 ** digits).toFixed(digits)}
      {suffix}
    </span>
  )
}

export function Checks({ checks }: { checks: GatewayCheck[] }) {
  return (
    <ol className="divide-y divide-ink/8">
      {checks.map((c, i) => (
        <li key={c.label} className="rise flex items-start gap-3 py-2.5" style={{ animationDelay: `${i * 40}ms` }}>
          <span className="mt-0.5 w-4 shrink-0 font-mono text-xs text-ink/45">{i + 1}</span>
          {c.status === 'pass' && <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ink" aria-label="passed" />}
          {c.status === 'fail' && <XCircle size={17} className="mt-0.5 shrink-0 text-signal" aria-label="failed" />}
          {c.status === 'skip' && <MinusCircle size={17} className="mt-0.5 shrink-0 text-ink/25" aria-label="not evaluated" />}
          <div className="min-w-0">
            <div className={cx('text-[15px] font-medium', c.status === 'skip' && 'text-ink/45')}>
              {c.label}
              {c.status === 'fail' && <span className="ml-2 font-mono text-[11px] uppercase">· stopped here</span>}
            </div>
            {c.status !== 'skip' && <div className="break-words text-sm text-ink/65">{c.detail}</div>}
          </div>
        </li>
      ))}
    </ol>
  )
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
          setTimeout(() => setDone(false), 1400)
        } catch {
          /* clipboard blocked by the browser: nothing else to do */
        }
      }}
      className="inline-flex min-h-8 items-center gap-1 rounded border border-ink/15 bg-white px-2 text-xs text-ink/75 hover:border-ink/40"
      aria-label={done ? 'Copied' : label}
    >
      {done ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />} {done ? 'Copied' : 'Copy'}
    </button>
  )
}

export function Json({ value, label }: { value: unknown; label?: string }) {
  const text = JSON.stringify(value, null, 2)
  return (
    <div className="relative">
      <div className="absolute right-2 top-2">
        <CopyButton text={text} label={label ? `Copy ${label}` : 'Copy'} />
      </div>
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-md bg-ink/[0.04] p-3 pr-20 font-mono text-xs leading-relaxed text-ink/85">
        {text}
      </pre>
    </div>
  )
}

/** Progressive disclosure: technical detail behind a labelled toggle. */
export function Expander({ label, children, defaultOpen = false }: { label: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium text-ink/80 hover:text-ink"
      >
        <ChevronDown size={16} aria-hidden className={cx('transition-transform duration-200', open && 'rotate-180')} />
        {label}
      </button>
      {open && <div className="rise mt-2">{children}</div>}
    </div>
  )
}
