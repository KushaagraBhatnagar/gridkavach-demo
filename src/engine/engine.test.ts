import { describe, expect, it } from 'vitest'
import { sign } from './crypto'
import { runLab } from './budgetLab'
import { ledger } from './ledger'
import { FEEDER, availableBudget, r2 } from './model'
import { Gateway, GridAuthority, KEYS, makeOperation, signOperation } from './protocol'

describe('deceptive firmware regression (must never change)', () => {
  const run = runLab()
  it('reproduces the frozen worked example', () => {
    expect(run.L).toBe(2.0)
    expect(r2(run.expectedPerOp)).toBe(0.19)
    expect(run.expectedPerOp).toBeCloseTo(0.192, 6)
    expect(run.worstCaseBasis).toBe(0.96)
    expect(run.weightedReservation).toBe(1.44)
    expect(r2(run.availableAfterOp1)).toBe(0.56)
    expect(run.staticActual).toBe(2.88)
    expect(r2(run.staticBelieved)).toBe(0.58)
    expect(run.gridkavachActual).toBe(0.96)
    expect(run.reductionPct.toFixed(1)).toBe('66.7')
    expect(run.finalBudget.A).toBe(0.96)
    expect(r2(availableBudget(run.finalBudget))).toBe(1.04)
    expect(run.reconcile.result).toBe('DISCREPANT')
    expect(run.frames).toHaveLength(7)
    expect(run.frames[6].e.frozen).toBe(true)
  })
  it('holds OP-2 and OP-3 while evidence is pending', () => {
    const f4 = run.frames[3]
    expect(f4.groups.G2).toBe('held')
    expect(f4.groups.G3).toBe('held')
    expect(run.points.map((p) => p.cActual)).toEqual([0, 0.96, 1.92, 2.88, 2.88])
    expect(run.points.map((p) => p.eActual)).toEqual([0, 0.96, 0.96, 0.96, 0.96])
  })
})

describe('gateway verdicts', () => {
  const setup = () => {
    const ga = new GridAuthority()
    const gw = new Gateway()
    const so = signOperation(makeOperation('G4', 100, 90, 'test'))
    const ir = ga.issue(so)
    return { ga, gw, so, st: ir.token! }
  }
  it('forwards an honest request once, then rejects the replay', () => {
    const { gw, so, st } = setup()
    expect(gw.check(so, st).verdict).toBe('FORWARDED')
    expect(gw.check(so, st).verdict).toBe('REJECTED')
  })
  it('rejects a forged Grid Token', () => {
    const { gw, so, st } = setup()
    const forged = { token: st.token, gridSig: sign(st.token, KEYS.attacker) }
    expect(gw.check(so, forged).verdict).toBe('REJECTED')
  })
  it('rejects a payload altered after signing', () => {
    const { gw, so, st } = setup()
    expect(gw.check({ ...so, op: { ...so.op, targetPct: 0 } }, st).verdict).toBe('REJECTED')
  })
  it('rejects an expired token', () => {
    const ga = new GridAuthority()
    const so = signOperation(makeOperation('G4', 100, 90, 'test'))
    const st = ga.issue(so, { validForMs: -60_000 }).token!
    expect(new Gateway().check(so, st).verdict).toBe('REJECTED')
  })
  it('rejects a token reused on another operation', () => {
    const { gw, st } = setup()
    const other = signOperation(makeOperation('G4', 100, 90, 'other'))
    expect(gw.check(other, st).verdict).toBe('REJECTED')
  })
  it('holds a >20% change without the Independent Reviewer key', () => {
    const ga = new GridAuthority()
    const so = signOperation(makeOperation('G4', 100, 50, 'big'))
    const st = ga.issue(so).token!
    expect(new Gateway().check(so, st).verdict).toBe('HOLD')
  })
})

describe('earning trust', () => {
  it('charges a proven group its expected impact instead of worst case', () => {
    const ga = new GridAuthority()
    const test = signOperation(makeOperation('G1', 100, 50, 'test op'))
    const unproven = ga.issue(test, { coSign: true })
    expect(unproven.basis).toBe('worst-case')
    expect(unproven.chargeMW).toBe(0.96)
    const rec = ga.reconcile(test.op.opId, 0.48)!
    expect(rec.result).toBe('CONSISTENT')
    expect(ga.budget.A).toBe(0.48)
    const next = ga.issue(signOperation(makeOperation('G2', 100, 50, 'same request')), { coSign: true })
    expect(next.basis).toBe('expected')
    expect(next.chargeMW).toBe(0.48)
    expect(r2(FEEDER.w * next.chargeMW)).toBe(0.72)
  })
  it('requires both feeder and DISCOM headroom', () => {
    const ga = new GridAuthority()
    ga.loadOtherFeeders(1.2)
    const ir = ga.issue(signOperation(makeOperation('G4', 100, 85, 'x')))
    expect(ir.issued).toBe(false)
    expect(ir.node).toBe('discom')
  })
})

describe('ledger', () => {
  it('detects an insider edit', async () => {
    await ledger.append('Test', 'A', 'one')
    await ledger.append('Test', 'B', 'two')
    await ledger.append('Test', 'C', 'three')
    expect((await ledger.verify()).ok).toBe(true)
    const second = ledger.getSnapshot()[1]
    ledger.tamper(second.seq, 'edited')
    const check = await ledger.verify()
    expect(check.ok).toBe(false)
    expect(check.brokenAt).toBe(second.seq)
  })
})
