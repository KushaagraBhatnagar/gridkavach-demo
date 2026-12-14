/** Simulated 11 kV feeder used across the prototype. All figures are illustrative. */
export const FEEDER = {
  id: 'F-07',
  name: 'Feeder F-07 · 11 kV',
  substation: 'Substation S-3',
  limitDownMW: 2.0, // L↓: max export decrease the node may absorb in one evidence window
  limitUpMW: 1.2, // L↑: max export increase (reverse-flow / over-voltage headroom)
  mdcMW: 0.4, // minimum detectable change at feeder SCADA, 4σ
  w: 1.5, // penalty weight on unproven impact
  evidenceIntervalMin: 15,
  xPct: 20, // gateway rule: >20 % of rating per rolling hour needs the Independent Reviewer key
  policyVersion: 'P-2026.12',
} as const

/** Upstream node. Its budget is shared by every feeder in the circle, so background load comes from other feeders. */
export const DISCOM = {
  id: 'DN-1',
  name: 'DISCOM North circle',
  limitDownMW: 6.0,
  otherFeedersProvenMW: 2.4, // A already proven on other feeders this window
  otherFeedersUnprovenMW: 0.8, // U already reserved on other feeders this window
} as const

export type Cohort = {
  id: string
  vendor: string
  firmware: string
  homes: number
  kwPerHome: number // forecast available power per home at 11:00 (clear-sky model)
  area: string
}

export const COHORTS: Cohort[] = [
  { id: 'G1', vendor: 'Vendor A', firmware: 'fw 3.2', homes: 400, kwPerHome: 2.4, area: 'Block North' },
  { id: 'G2', vendor: 'Vendor A', firmware: 'fw 3.2', homes: 400, kwPerHome: 2.4, area: 'Block Central' },
  { id: 'G3', vendor: 'Vendor A', firmware: 'fw 3.2', homes: 400, kwPerHome: 2.4, area: 'Block South' },
  { id: 'G4', vendor: 'Vendor B', firmware: 'fw 1.8', homes: 250, kwPerHome: 2.2, area: 'Market Road' },
]

export const cohortById = (id: string) => COHORTS.find((c) => c.id === id) ?? COHORTS[0]

/** Vendor + firmware on one node: the unit that gets frozen on a discrepancy. */
export const trustGroupOf = (c: Cohort) => `${c.vendor} · ${c.firmware}`

/** Forecast available power of the whole group in MW (worst-case physical impact). */
export const availableMW = (c: Cohort) => (c.homes * c.kwPerHome) / 1000

/** Expected export decrease when the group is commanded from prevPct to targetPct. */
export const expectedDeltaMW = (c: Cohort, prevPct: number, targetPct: number) =>
  (availableMW(c) * Math.max(0, prevPct - targetPct)) / 100

export type Budget = { L: number; A: number; U: number; w: number }

/** Available = L − A − w·U */
export const availableBudget = (b: Budget) => b.L - b.A - b.w * b.U

export const r2 = (n: number) => Math.round(n * 100) / 100
export const mw = (n: number) => `${r2(n).toFixed(2)} MW`
