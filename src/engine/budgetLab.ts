import { type Budget, FEEDER, availableBudget, cohortById, expectedDeltaMW, r2 } from './model'
import { GridAuthority, type ReconcileResult, makeOperation, signOperation } from './protocol'

/**
 * Worked example: compromised firmware in the Vendor A · fw 3.2 group.
 * Each operation commands 400 homes from 100 % to 80 % export. The firmware
 * actually goes to 0 % and reports 80 %.
 *
 * Every number is produced by running the real engine: a GridAuthority for
 * GridKavach and a StaticCap for the conventional baseline. Nothing is typed
 * in by hand.
 */

export const LAB_SETUP = {
  commandPct: 80,
  firmwareActualPct: 0,
  groups: ['G1', 'G2', 'G3'] as const,
}

/** Conventional baseline: a fixed cap on what devices say they did. No meter evidence. */
export class StaticCap {
  readonly L: number
  believed = 0
  constructor(L: number) {
    this.L = L
  }
  admit(expectedMW: number) {
    const ok = this.believed + expectedMW <= this.L + 1e-9
    if (ok) this.believed += expectedMW
    return ok
  }
  get remaining() {
    return this.L - this.believed
  }
}

export type Tone = 'ok' | 'alert' | 'neutral'
export type GroupState = 'normal' | 'curtailed' | 'held' | 'frozen'
export type OpRow = { id: string; group: string; area: string; status: string; tone: Tone }

export type LabFrame = {
  step: number // 1..7
  time: string
  chartIdx: number // last chart point revealed
  title: string
  caption: string
  c: { decision: string; decisionTone: Tone; expected: number; believed: number; actual: number; remaining: number; ops: OpRow[] }
  e: {
    decision: string
    decisionTone: Tone
    expected: number
    observed: number | null // null = no independent evidence yet
    worstCaseBasis: number
    budget: Budget
    discom: Budget
    actual: number
    frozen: boolean
    ops: OpRow[]
  }
  groups: Record<string, GroupState>
  evidence?: { expected: number; observed: number; mdc: number; result?: ReconcileResult['result'] }
}

export type ChartPoint = { time: string; cActual: number; cBelieved: number; eActual: number }

export type LabRun = {
  frames: LabFrame[]
  points: ChartPoint[]
  expectedPerOp: number
  actualPerOp: number
  worstCaseBasis: number
  weightedReservation: number
  availableAfterOp1: number
  L: number
  w: number
  mdc: number
  staticActual: number
  staticBelieved: number
  gridkavachActual: number
  reductionPct: number
  finalBudget: Budget
  reconcile: ReconcileResult
}

export const fmt = (n: number) => r2(n).toFixed(2)

export function runLab(): LabRun {
  const ga = new GridAuthority()
  const cap = new StaticCap(FEEDER.limitDownMW)
  const g = LAB_SETUP.groups.map((id) => cohortById(id))
  const expectedPerOp = expectedDeltaMW(g[0], 100, LAB_SETUP.commandPct)
  const actualPerOp = expectedDeltaMW(g[0], 100, LAB_SETUP.firmwareActualPct)

  const frames: LabFrame[] = []
  const points: ChartPoint[] = []
  const groups: Record<string, GroupState> = { G1: 'normal', G2: 'normal', G3: 'normal', G4: 'normal' }
  let cActual = 0
  let eActual = 0
  const cOps: OpRow[] = []
  const eOps: OpRow[] = []

  const point = (time: string) => points.push({ time, cActual: r2(cActual), cBelieved: r2(cap.believed), eActual: r2(eActual) })
  const snap = (f: Omit<LabFrame, 'groups' | 'c' | 'e' | 'chartIdx'> & { c: Partial<LabFrame['c']>; e: Partial<LabFrame['e']> }) => {
    frames.push({
      ...f,
      chartIdx: points.length - 1,
      groups: { ...groups },
      c: { decision: 'Idle', decisionTone: 'neutral', expected: 0, believed: cap.believed, actual: r2(cActual), remaining: cap.remaining, ops: [...cOps], ...f.c },
      e: {
        decision: 'Idle',
        decisionTone: 'neutral',
        expected: 0,
        observed: null,
        worstCaseBasis: 0,
        budget: { ...ga.budget },
        discom: { ...ga.discom },
        actual: r2(eActual),
        frozen: false,
        ops: [...eOps],
        ...f.e,
      },
    })
  }

  // 1 — normal operation
  point('10:55')
  snap({
    step: 1,
    time: '10:55',
    title: 'Normal operation',
    caption: `Feeder F-07 can absorb at most ${fmt(FEEDER.limitDownMW)} MW of export decrease. Vendor A · fw 3.2 has no proven record on this feeder yet.`,
    c: {},
    e: {},
  })

  // 2 — valid operation requested
  const op1 = signOperation(makeOperation('G1', 100, LAB_SETUP.commandPct, 'Fleet curtailment'))
  snap({
    step: 2,
    time: '11:00',
    title: 'Valid operation requested',
    caption: `A correctly signed request arrives: set 400 homes in ${g[0].area} to ${LAB_SETUP.commandPct}% export. Expected decrease ${fmt(expectedPerOp)} MW.`,
    c: { decision: 'Evaluating', expected: expectedPerOp },
    e: { decision: 'Evaluating', expected: expectedPerOp },
  })

  // 3 — decision; the firmware lies
  const ir1 = ga.issue(op1)
  const availableAfterOp1 = availableBudget(ga.budget)
  cap.admit(expectedPerOp)
  cActual += actualPerOp
  if (ir1.issued) eActual += actualPerOp
  groups.G1 = 'curtailed'
  cOps.push({ id: 'OP-1', group: 'G1', area: g[0].area, status: 'Admitted · device says done', tone: 'neutral' })
  eOps.push({ id: 'OP-1', group: 'G1', area: g[0].area, status: 'Admitted · worst case reserved', tone: 'neutral' })
  point('11:00')
  snap({
    step: 3,
    time: '11:00',
    title: 'GridKavach reserves worst-case capacity',
    caption: `Both approaches admit OP-1. GridKavach charges the unproven group its worst case, ${fmt(ir1.chargeMW)} MW, and sets aside w × U = ${FEEDER.w} × ${fmt(ir1.chargeMW)} = ${fmt(FEEDER.w * ir1.chargeMW)} MW. The inverters report ${LAB_SETUP.commandPct}% but actually go to ${LAB_SETUP.firmwareActualPct}%.`,
    c: { decision: 'Admitted', decisionTone: 'ok', expected: expectedPerOp },
    e: { decision: ir1.issued ? 'Admitted · reserved' : 'Held', decisionTone: ir1.issued ? 'ok' : 'alert', expected: expectedPerOp, worstCaseBasis: ir1.chargeMW },
  })

  // 4 — OP-2 and OP-3 arrive while evidence is pending
  const times = ['11:05', '11:10']
  const held: number[] = []
  for (const k of [1, 2]) {
    const so = signOperation(makeOperation(g[k].id, 100, LAB_SETUP.commandPct, 'Fleet curtailment'))
    const ir = ga.issue(so)
    const capOk = cap.admit(expectedPerOp)
    if (capOk) cActual += actualPerOp
    if (ir.issued) eActual += actualPerOp
    else held.push(r2(FEEDER.w * ir.chargeMW))
    groups[g[k].id] = ir.issued ? 'curtailed' : 'held'
    cOps.push({ id: `OP-${k + 1}`, group: g[k].id, area: g[k].area, status: capOk ? 'Admitted · device says done' : 'Refused · cap reached', tone: 'neutral' })
    eOps.push({ id: `OP-${k + 1}`, group: g[k].id, area: g[k].area, status: ir.issued ? 'Admitted' : 'Held · awaiting evidence', tone: ir.issued ? 'neutral' : 'alert' })
    point(times[k - 1])
  }
  snap({
    step: 4,
    time: '11:05–11:10',
    title: 'More requests while evidence is pending',
    caption: `OP-2 and OP-3 arrive before any meter reading. The static cap admits both. GridKavach holds them: each needs ${fmt(held[0] ?? 0)} MW but only ${fmt(availableBudget(ga.budget))} MW remains.`,
    c: { decision: 'Admitted ×2', decisionTone: 'ok', expected: 3 * expectedPerOp },
    e: { decision: `Held ×${held.length}`, decisionTone: 'alert', expected: expectedPerOp, worstCaseBasis: ir1.chargeMW },
  })

  // 5 — feeder meter evidence arrives
  const observed = r2(eActual)
  point('11:15')
  snap({
    step: 5,
    time: '11:15',
    title: 'Feeder meter evidence arrives',
    caption: `The 15-minute SCADA interval closes. The inverters reported ${LAB_SETUP.commandPct}% export, but the feeder meter shows they went to ${LAB_SETUP.firmwareActualPct}%: ${fmt(observed)} MW lost against ${fmt(expectedPerOp)} MW expected.`,
    c: { decision: 'No meter check', expected: 3 * expectedPerOp },
    e: { decision: 'Comparing evidence', expected: expectedPerOp, observed, worstCaseBasis: ir1.chargeMW },
    evidence: { expected: expectedPerOp, observed, mdc: FEEDER.mdcMW },
  })

  // 6 — discrepancy, freeze, incident
  const rec = ga.reconcile(op1.op.opId, observed)!
  const frozen = rec.result === 'DISCREPANT'
  if (frozen) {
    for (const id of LAB_SETUP.groups) groups[id] = 'frozen'
    eOps[0] = { ...eOps[0], status: 'Discrepant · charged at observed', tone: 'alert' }
    for (let k = 1; k < eOps.length; k++) eOps[k] = { ...eOps[k], status: 'Refused · frozen, needs 2nd key', tone: 'alert' }
  }
  snap({
    step: 6,
    time: '11:15',
    title: 'Discrepancy found, group frozen',
    caption: `The gap of ${fmt(Math.abs(observed - expectedPerOp))} MW is above the ${fmt(FEEDER.mdcMW)} MW minimum detectable change. A is charged at the observed value, Vendor A · fw 3.2 is frozen, and an incident report is drafted for human review.`,
    c: { decision: 'No meter check', expected: 3 * expectedPerOp },
    e: { decision: rec.result, decisionTone: frozen ? 'alert' : 'ok', expected: expectedPerOp, observed, worstCaseBasis: ir1.chargeMW, frozen },
    evidence: { expected: expectedPerOp, observed, mdc: FEEDER.mdcMW, result: rec.result },
  })

  const staticActual = r2(cActual)
  const gridkavachActual = r2(eActual)
  const reductionPct = ((staticActual - gridkavachActual) / staticActual) * 100

  // 7 — outcome
  snap({
    step: 7,
    time: '11:15',
    title: 'Outcome',
    caption: `GridKavach limited the simulated impact to ${fmt(gridkavachActual)} MW, compared with ${fmt(staticActual)} MW under the static cap (${reductionPct.toFixed(1)}% lower, illustrative).`,
    c: { decision: staticActual > FEEDER.limitDownMW ? 'Limit exceeded · undetected' : 'Within limit', decisionTone: staticActual > FEEDER.limitDownMW ? 'alert' : 'ok', expected: 3 * expectedPerOp },
    e: { decision: 'Contained · group frozen', decisionTone: 'ok', expected: expectedPerOp, observed, worstCaseBasis: ir1.chargeMW, frozen },
    evidence: { expected: expectedPerOp, observed, mdc: FEEDER.mdcMW, result: rec.result },
  })

  return {
    frames,
    points,
    expectedPerOp,
    actualPerOp,
    worstCaseBasis: ir1.chargeMW,
    weightedReservation: r2(FEEDER.w * ir1.chargeMW),
    availableAfterOp1,
    L: FEEDER.limitDownMW,
    w: FEEDER.w,
    mdc: FEEDER.mdcMW,
    staticActual,
    staticBelieved: cap.believed,
    gridkavachActual,
    reductionPct,
    finalBudget: { ...ga.budget },
    reconcile: rec,
  }
}

export const LAB = runLab()
