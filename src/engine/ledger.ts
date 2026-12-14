import { canonical, sha256 } from './crypto'

export type LedgerEntry = {
  seq: number
  ts: string
  actor: string
  event: string
  detail: string
  /** Where in the prototype the decision was made (tab or scenario). */
  source: string
  prevHash: string
  hash: string
}

export type ChainCheck = { ok: boolean; checked: number; brokenAt?: number }

const GENESIS = '0'.repeat(64)

const bodyOf = (e: Omit<LedgerEntry, 'hash'>) =>
  canonical({ seq: e.seq, ts: e.ts, actor: e.actor, event: e.event, detail: e.detail, source: e.source, prevHash: e.prevHash })

/**
 * Append-only, hash-chained decision log. Each entry commits to the previous
 * entry's hash, so editing any past entry breaks every link after it.
 */
class Ledger {
  private entries: LedgerEntry[] = []
  private snapshot: LedgerEntry[] = []
  private listeners = new Set<() => void>()
  private queue: Promise<void> = Promise.resolve()
  private source = 'Setup'

  /** Tag subsequent entries with the part of the prototype that produced them. */
  setSource(source: string) {
    this.source = source
  }

  append(actor: string, event: string, detail: string): Promise<void> {
    const source = this.source
    this.queue = this.queue.then(async () => {
      const prev = this.entries.at(-1)
      const draft = {
        seq: (prev?.seq ?? 0) + 1,
        ts: new Date().toISOString(),
        actor,
        event,
        detail,
        source,
        prevHash: prev?.hash ?? GENESIS,
      }
      const hash = await sha256(bodyOf(draft))
      this.entries.push({ ...draft, hash })
      this.emit()
    })
    return this.queue
  }

  async verify(): Promise<ChainCheck> {
    let prevHash = GENESIS
    for (const e of this.entries) {
      const recomputed = await sha256(bodyOf({ ...e, prevHash: e.prevHash }))
      if (e.prevHash !== prevHash || recomputed !== e.hash) {
        return { ok: false, checked: this.entries.length, brokenAt: e.seq }
      }
      prevHash = e.hash
    }
    return { ok: true, checked: this.entries.length }
  }

  /** Demo only: silently rewrite a past entry without re-hashing, as an insider would. */
  tamper(seq: number, newDetail: string) {
    this.entries = this.entries.map((e) => (e.seq === seq ? { ...e, detail: newDetail } : e))
    this.emit()
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  getSnapshot = () => this.snapshot

  private emit() {
    this.snapshot = [...this.entries]
    this.listeners.forEach((fn) => fn())
  }
}

export const ledger = new Ledger()
