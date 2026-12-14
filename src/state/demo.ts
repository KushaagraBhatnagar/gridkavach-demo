import { useSyncExternalStore } from 'react'

/**
 * Small shared store so the guided tour can drive the real Interactive Demo
 * (step, play state, speed) and the ledger's verify action.
 */
export type Tab = 'overview' | 'lab' | 'scenarios' | 'console' | 'ledger' | 'model'

type State = {
  tab: Tab
  labStep: number // 0-based frame index
  playing: boolean
  speed: 0.5 | 1 | 2
  tourStep: number | null
  verifyRequest: number // bump to ask the ledger to verify
  mathOpen: boolean
  ledgerSource: string // pre-selected ledger filter
}

let state: State = {
  tab: 'overview',
  labStep: 0,
  playing: false,
  speed: 1,
  tourStep: null,
  verifyRequest: 0,
  mathOpen: false,
  ledgerSource: 'all',
}
const listeners = new Set<() => void>()

export const demo = {
  get: () => state,
  set(patch: Partial<State> | ((s: State) => Partial<State>)) {
    const p = typeof patch === 'function' ? patch(state) : patch
    state = { ...state, ...p }
    listeners.forEach((l) => l())
  },
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },
}

export function useDemo<T>(select: (s: State) => T): T {
  return useSyncExternalStore(demo.subscribe, () => select(state))
}

export const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'lab', label: 'Interactive Demo' },
  { id: 'scenarios', label: 'Security Scenarios' },
  { id: 'console', label: 'Command Console' },
  { id: 'ledger', label: 'Audit Ledger' },
  { id: 'model', label: 'How It Works' },
]

export function goTo(tab: Tab, anchor?: string, ledgerSource = 'all') {
  demo.set({ tab, ledgerSource })
  history.replaceState(null, '', `#${tab}`)
  requestAnimationFrame(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    else window.scrollTo({ top: 0 })
  })
}
