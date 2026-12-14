import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { LAB, fmt } from '../engine/budgetLab'
import { type Tab, demo, goTo, useDemo } from '../state/demo'
import { Button, cx, prefersReducedMotion } from './ui'

type TourStep = {
  title: string
  body: string
  tab: Tab
  target: string | null
  labStep?: number
  onEnter?: () => void
}

const STEPS: TourStep[] = [
  {
    title: 'The real-world problem',
    body: 'Rooftop solar inverters are controlled remotely through vendor platforms. A command can be perfectly signed and still cause an unexpected grid impact.',
    tab: 'overview',
    target: 'ov-hero',
  },
  {
    title: 'Why a static cap is not enough',
    body: 'A conventional static cap only counts what devices say they did. It has no independent way to check the grid.',
    tab: 'lab',
    target: 'lab-compare',
    labStep: 0,
  },
  {
    title: 'Start the comparison',
    body: 'One valid, signed request: 400 homes to 80% export. Both approaches admit it. The firmware secretly goes to 0%.',
    tab: 'lab',
    target: 'lab-caption',
    labStep: 2,
  },
  {
    title: 'Pending reservation',
    body: `GridKavach does not trust an unproven group. It reserves the worst case, ${fmt(LAB.worstCaseBasis)} MW, weighted to ${fmt(LAB.weightedReservation)} MW, leaving ${fmt(LAB.availableAfterOp1)} MW.`,
    tab: 'lab',
    target: 'math',
    labStep: 2,
  },
  {
    title: 'Why OP-2 and OP-3 are held',
    body: 'Two more requests arrive before any meter reading. Each needs more capacity than remains, so GridKavach holds them. The static cap admits both.',
    tab: 'lab',
    target: 'lab-gridkavach',
    labStep: 3,
  },
  {
    title: 'The meter disagrees',
    body: `The feeder meter shows ${fmt(LAB.gridkavachActual)} MW lost against ${fmt(LAB.expectedPerOp)} MW expected. That gap is above the detection threshold, so the group is frozen.`,
    tab: 'lab',
    target: 'lab-chart',
    labStep: 5,
  },
  {
    title: 'Impact reduction',
    body: `${LAB.reductionPct.toFixed(1)}% lower simulated impact: ${fmt(LAB.gridkavachActual)} MW instead of ${fmt(LAB.staticActual)} MW. Illustrative, not real-world performance.`,
    tab: 'lab',
    target: 'lab-outcome',
    labStep: 6,
  },
  {
    title: 'Audit evidence',
    body: 'Every decision is written to a SHA-256 hash chain. The tour just verified it; try "Simulate insider edit" afterwards to see a break detected.',
    tab: 'ledger',
    target: 'ledger-actions',
    onEnter: () => demo.set((s) => ({ verifyRequest: s.verifyRequest + 1 })),
  },
  {
    title: 'In one line',
    body: 'Three independent witnesses (command, grid, meter) plus an evidence-based safety budget. Secure Every Command. Verify Every Outcome.',
    tab: 'overview',
    target: 'ov-pillars',
  },
]

const AUTO_MS = 7000

export function GuidedTour() {
  const step = useDemo((s) => s.tourStep)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [auto, setAuto] = useState(true)
  const cardRef = useRef<HTMLDivElement>(null)
  const active = step !== null
  const s = active ? STEPS[step] : null

  // enter a step: drive the real app
  useEffect(() => {
    if (!s) return
    goTo(s.tab)
    if (s.labStep !== undefined) demo.set({ labStep: s.labStep, playing: false })
    s.onEnter?.()
    const t = setTimeout(() => {
      const el = s.target ? document.getElementById(s.target) : null
      el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })
      cardRef.current?.focus()
    }, 80)
    return () => clearTimeout(t)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  // track the target's position
  useEffect(() => {
    if (!s) return
    let raf = 0
    const loop = () => {
      const el = s.target ? document.getElementById(s.target) : null
      setRect(el ? el.getBoundingClientRect() : null)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [s])

  // auto-advance
  useEffect(() => {
    if (!active || !auto) return
    if (step >= STEPS.length - 1) return
    const t = setTimeout(() => demo.set({ tourStep: step + 1 }), AUTO_MS)
    return () => clearTimeout(t)
  }, [active, auto, step])

  // keyboard
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exit()
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') prev()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!active || !s) return null

  const next = () => demo.set({ tourStep: Math.min(STEPS.length - 1, step + 1) })
  const prev = () => demo.set({ tourStep: Math.max(0, step - 1) })
  const exit = () => demo.set({ tourStep: null })
  const restart = () => {
    setAuto(true)
    demo.set({ tourStep: 0 })
  }
  const last = step === STEPS.length - 1
  const pad = 8

  return (
    <>
      {rect && rect.width > 0 ? (
        <div
          aria-hidden
          className="pointer-events-none fixed z-40 rounded-lg transition-all duration-300"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgba(15,42,61,0.45), 0 0 0 3px #E8A33D',
          }}
        />
      ) : (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-40 bg-ink/45" />
      )}

      <div
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-lg border border-ink/15 bg-white p-5 shadow-xl outline-none sm:bottom-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-xs text-ink/60">
              Guided demo · {step + 1} of {STEPS.length}
            </div>
            <h2 id="tour-title" className="mt-0.5 text-lg font-semibold">
              {s.title}
            </h2>
          </div>
          <button onClick={exit} aria-label="Exit guided demo" className="flex min-h-11 min-w-11 items-center justify-center rounded text-ink/60 hover:text-ink">
            <X size={18} />
          </button>
        </div>
        <p className="mt-2 text-[16px] leading-relaxed text-ink/85" aria-live="polite">
          {s.body}
        </p>
        <div className="mt-3 flex h-1.5 gap-1" aria-hidden>
          {STEPS.map((_, k) => (
            <span key={k} className={cx('flex-1 rounded-full', k <= step ? 'bg-ink' : 'bg-ink/12')} />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="ghost" onClick={prev} disabled={step === 0} aria-label="Previous tour step">
            <ChevronLeft size={16} aria-hidden /> Previous
          </Button>
          {last ? (
            <Button onClick={exit}>Finish</Button>
          ) : (
            <Button onClick={next}>
              Next <ChevronRight size={16} aria-hidden />
            </Button>
          )}
          <Button variant="quiet" onClick={() => setAuto((a) => !a)} aria-pressed={!auto}>
            {auto ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />} {auto ? 'Pause' : 'Auto-play'}
          </Button>
          <Button variant="quiet" onClick={restart}>
            <RotateCcw size={15} aria-hidden /> Restart
          </Button>
          <Button variant="quiet" onClick={exit} className="ml-auto">
            Skip
          </Button>
        </div>
        <div className="mt-1 text-xs text-ink/55">Keys: ← → to move, Esc to exit.</div>
      </div>
    </>
  )
}

export const startTour = () => demo.set({ tourStep: 0 })
