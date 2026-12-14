import { type KeyPair, fingerprint, newKeyPair, randomNonce, sign, verify } from './crypto'
import {
  type Budget,
  DISCOM,
  FEEDER,
  availableBudget,
  availableMW,
  cohortById,
  expectedDeltaMW,
  mw,
  r2,
  trustGroupOf,
} from './model'

/* ---------------------------------------------------------------- keys ---- */

export const KEYS = {
  command: newKeyPair(),
  grid: newKeyPair(),
  independent: newKeyPair(),
  attacker: newKeyPair(),
}

export const ROLES: { id: keyof typeof KEYS; name: string; holder: string; key: KeyPair }[] = [
  { id: 'command', name: 'Command Authority', holder: 'Vendor / fleet platform', key: KEYS.command },
  { id: 'grid', name: 'Grid Authority', holder: 'DISCOM · separate team and keys', key: KEYS.grid },
  { id: 'independent', name: 'Independent Reviewer', holder: 'Utility-designated authority · exceptional operations only', key: KEYS.independent },
]

export const keyFingerprint = (id: keyof typeof KEYS) => fingerprint(KEYS[id].publicKey)

/* ----------------------------------------------------------- messages ---- */

export type Operation = {
  opId: string
  cohortId: string
  action: 'SET_EXPORT_LIMIT'
  prevPct: number
  targetPct: number
  reason: string
  policyVersion: string
  issuedAt: number
}

export type SignedOperation = { op: Operation; commandSig: string }

export type GridToken = {
  opId: string
  cohortId: string
  prevPct: number
  targetPct: number
  policyVersion: string
  direction: 'down'
  reservedMW: number
  basis: 'worst-case' | 'expected'
  nonce: string
  notBefore: number
  notAfter: number
}

export type SignedToken = { token: GridToken; gridSig: string; independentSig?: string }

let opCounter = 1040

export function makeOperation(cohortId: string, prevPct: number, targetPct: number, reason: string): Operation {
  opCounter += 1
  return {
    opId: `OP-${opCounter}`,
    cohortId,
    action: 'SET_EXPORT_LIMIT',
    prevPct,
    targetPct,
    reason,
    policyVersion: FEEDER.policyVersion,
    issuedAt: Date.now(),
  }
}

export const signOperation = (op: Operation, key: KeyPair = KEYS.command): SignedOperation => ({
  op,
  commandSig: sign(op, key),
})

/* ------------------------------------------------------------ gateway ---- */

export type CheckStatus = 'pass' | 'fail' | 'skip'
export type Check = { label: string; status: CheckStatus; detail: string }
export type Verdict = 'FORWARDED' | 'HOLD' | 'REJECTED'
export type GatewayResult = { verdict: Verdict; reason: string; checks: Check[] }

const GATEWAY_CHECKS = [
  'Command Authority signature',
  'Grid Token attached',
  'Grid Authority signature',
  'Token matches the exact operation',
  'Validity window',
  'Nonce unused (replay)',
  `Magnitude rule (>${FEEDER.xPct}% needs reviewer key)`,
] as const

/**
 * Edge enforcement point. It holds only public keys and a nonce cache, so it
 * works offline. It never decides policy; it checks that both authorities
 * signed this exact operation.
 */
export class Gateway {
  private used = new Set<string>()

  check(so: SignedOperation, st: SignedToken | undefined, now = Date.now()): GatewayResult {
    const checks: Check[] = GATEWAY_CHECKS.map((label) => ({ label, status: 'skip', detail: 'Not evaluated' }))
    const set = (i: number, status: CheckStatus, detail: string) => (checks[i] = { ...checks[i], status, detail })
    const stop = (verdict: Verdict, reason: string): GatewayResult => ({ verdict, reason, checks })

    const { op } = so
    if (!verify(op, so.commandSig, KEYS.command.publicKey)) {
      set(0, 'fail', 'Signature does not verify against the registered Command Authority key.')
      return stop('REJECTED', 'Command signature invalid or payload altered after signing')
    }
    set(0, 'pass', `Ed25519 valid · key ${keyFingerprint('command')}`)

    if (!st) {
      set(1, 'fail', 'No Grid Token. A valid vendor signature alone does not authorise a grid-facing change.')
      return stop('HOLD', 'Awaiting Grid Token from the Grid Authority')
    }
    set(1, 'pass', `Token for ${st.token.opId}`)

    if (!verify(st.token, st.gridSig, KEYS.grid.publicKey)) {
      set(2, 'fail', 'Token signature does not verify against the Grid Authority key.')
      return stop('REJECTED', 'Grid Token forged or modified')
    }
    set(2, 'pass', `Ed25519 valid · key ${keyFingerprint('grid')}`)

    const t = st.token
    const mismatch = [
      t.opId !== op.opId && 'opId',
      t.cohortId !== op.cohortId && 'cohort',
      t.prevPct !== op.prevPct && 'from %',
      t.targetPct !== op.targetPct && 'target %',
      t.policyVersion !== op.policyVersion && 'policy',
    ].filter(Boolean)
    if (mismatch.length) {
      set(3, 'fail', `Token was issued for a different operation (${mismatch.join(', ')}).`)
      return stop('REJECTED', 'Token does not cover this operation')
    }
    set(3, 'pass', `${op.opId} · ${op.cohortId} · ${op.prevPct}% → ${op.targetPct}% · ${op.policyVersion}`)

    if (now < t.notBefore || now > t.notAfter) {
      set(4, 'fail', `Token valid until ${new Date(t.notAfter).toLocaleTimeString()}; now ${new Date(now).toLocaleTimeString()}.`)
      return stop('REJECTED', 'Token expired or not yet valid')
    }
    set(4, 'pass', `Valid for ${Math.round((t.notAfter - now) / 1000)} s more`)

    if (this.used.has(t.nonce)) {
      set(5, 'fail', `Nonce ${t.nonce} was already consumed by an earlier execution.`)
      return stop('REJECTED', 'Replay: this token has already been used')
    }
    set(5, 'pass', `Nonce ${t.nonce} fresh`)

    const changePct = Math.abs(op.prevPct - op.targetPct)
    if (changePct > FEEDER.xPct) {
      if (!verify(t, st.independentSig, KEYS.independent.publicKey)) {
        set(6, 'fail', `${changePct}% change exceeds ${FEEDER.xPct}% of rating; no Independent Reviewer signature.`)
        return stop('HOLD', 'Large change needs the independent second key')
      }
      set(6, 'pass', `${changePct}% change · Independent Reviewer co-signed`)
    } else {
      set(6, 'pass', `${changePct}% change · within ${FEEDER.xPct}% rule`)
    }

    this.used.add(t.nonce)
    return stop('FORWARDED', 'Both authorities signed this exact operation; forwarded to inverters')
  }
}

/* ----------------------------------------------------- grid authority ---- */

export type Risk = 'Routine' | 'Unusual' | 'High impact'

export type IssueResult = {
  issued: boolean
  token?: SignedToken
  reason: string
  chargeMW: number
  basis: 'worst-case' | 'expected'
  risk: Risk
  /** Node that refused, when not issued for lack of headroom. */
  node?: 'feeder' | 'discom'
  before: Budget
  after: Budget
  discomBefore: Budget
  discomAfter: Budget
}

export type ReconcileResult = {
  result: 'CONSISTENT' | 'DISCREPANT' | 'NOT CONTRADICTED'
  expectedMW: number
  observedMW: number
  mdcMW: number
  detail: string
  before: Budget
  after: Budget
}

const riskOf = (changePct: number): Risk => (changePct >= 50 ? 'High impact' : changePct > FEEDER.xPct ? 'Unusual' : 'Routine')

/**
 * DISCOM-side authority. Owns the feeder budget, writes the reservation at
 * token issuance, and charges unproven trust groups at worst case until a
 * Consistent record exists.
 */
export class GridAuthority {
  budget: Budget = { L: FEEDER.limitDownMW, A: 0, U: 0, w: FEEDER.w }
  discom: Budget = { L: DISCOM.limitDownMW, A: DISCOM.otherFeedersProvenMW, U: DISCOM.otherFeedersUnprovenMW, w: FEEDER.w }
  trusted = new Set<string>()
  frozen = new Set<string>()
  private reservations = new Map<string, { cohortId: string; chargeMW: number; expectedMW: number }>()

  issue(
    so: SignedOperation,
    opts: { validForMs?: number; coSign?: boolean } = {},
  ): IssueResult {
    const before = { ...this.budget }
    const discomBefore = { ...this.discom }
    const c = cohortById(so.op.cohortId)
    const group = trustGroupOf(c)
    const changePct = Math.abs(so.op.prevPct - so.op.targetPct)
    const risk = riskOf(changePct)
    const expected = expectedDeltaMW(c, so.op.prevPct, so.op.targetPct)
    const worst = (availableMW(c) * so.op.prevPct) / 100
    const basis: IssueResult['basis'] = this.trusted.has(group) ? 'expected' : 'worst-case'
    const charge = r2(basis === 'expected' ? expected : worst)
    const refuse = (reason: string, node?: IssueResult['node']): IssueResult => ({
      issued: false,
      reason,
      node,
      chargeMW: charge,
      basis,
      risk,
      before,
      after: before,
      discomBefore,
      discomAfter: discomBefore,
    })

    if (!verify(so.op, so.commandSig, KEYS.command.publicKey)) return refuse('Command signature invalid')
    if (this.frozen.has(group) && !opts.coSign)
      return refuse(`${group} is frozen after a discrepancy. Further commands need the Independent Reviewer key.`)

    const need = this.budget.w * charge
    const avail = availableBudget(this.budget)
    if (avail + 1e-9 < need) {
      return refuse(
        `Feeder F-07 headroom too low: needs w·ΔP = ${mw(need)}, available ${mw(avail)}. Held until evidence frees capacity.`,
        'feeder',
      )
    }
    const dAvail = availableBudget(this.discom)
    if (dAvail + 1e-9 < need) {
      return refuse(
        `DISCOM headroom too low: needs w·ΔP = ${mw(need)}, available ${mw(dAvail)} across all feeders. Held.`,
        'discom',
      )
    }

    this.budget = { ...this.budget, U: r2(this.budget.U + charge) }
    this.discom = { ...this.discom, U: r2(this.discom.U + charge) }
    this.reservations.set(so.op.opId, { cohortId: c.id, chargeMW: charge, expectedMW: expected })
    const now = Date.now()
    const token: GridToken = {
      opId: so.op.opId,
      cohortId: so.op.cohortId,
      prevPct: so.op.prevPct,
      targetPct: so.op.targetPct,
      policyVersion: so.op.policyVersion,
      direction: 'down',
      reservedMW: charge,
      basis,
      nonce: randomNonce(),
      notBefore: now - 1000,
      notAfter: now + (opts.validForMs ?? 10 * 60 * 1000),
    }
    const signed: SignedToken = { token, gridSig: sign(token, KEYS.grid) }
    if (opts.coSign) signed.independentSig = sign(token, KEYS.independent)
    return {
      issued: true,
      token: signed,
      reason: `Reserved ${mw(charge)} (${basis}) · ${risk}`,
      chargeMW: charge,
      basis,
      risk,
      before,
      after: { ...this.budget },
      discomBefore,
      discomAfter: { ...this.discom },
    }
  }

  /** Reservations held by other feeders in the circle (used to show DISCOM-level containment). */
  loadOtherFeeders(extraUnprovenMW: number) {
    const before = { ...this.discom }
    this.discom = { ...this.discom, U: r2(this.discom.U + extraUnprovenMW) }
    return { before, after: { ...this.discom } }
  }

  reservationOf(opId: string) {
    return this.reservations.get(opId)
  }

  /** A token that was never used (rejected at the gateway or expired) causes no impact, so its reservation lapses. */
  release(opId: string): boolean {
    const res = this.reservations.get(opId)
    if (!res) return false
    this.budget = { ...this.budget, U: r2(this.budget.U - res.chargeMW) }
    this.discom = { ...this.discom, U: r2(this.discom.U - res.chargeMW) }
    this.reservations.delete(opId)
    return true
  }

  reconcile(opId: string, observedMW: number): ReconcileResult | undefined {
    const res = this.reservations.get(opId)
    if (!res) return undefined
    const before = { ...this.budget }
    const c = cohortById(res.cohortId)
    const group = trustGroupOf(c)
    const mdc = FEEDER.mdcMW
    const gap = Math.abs(observedMW - res.expectedMW)
    const base = { expectedMW: r2(res.expectedMW), observedMW: r2(observedMW), mdcMW: mdc }

    if (gap > mdc) {
      this.budget = { ...this.budget, U: r2(this.budget.U - res.chargeMW), A: r2(this.budget.A + observedMW) }
      this.discom = { ...this.discom, U: r2(this.discom.U - res.chargeMW), A: r2(this.discom.A + observedMW) }
      this.frozen.add(group)
      this.trusted.delete(group)
      this.reservations.delete(opId)
      return {
        ...base,
        result: 'DISCREPANT',
        detail: `Gap ${mw(Math.abs(base.observedMW - base.expectedMW))} exceeds MDC ${mw(mdc)}. Charged at observed impact; ${group} frozen.`,
        before,
        after: { ...this.budget },
      }
    }
    if (res.expectedMW >= mdc) {
      this.budget = { ...this.budget, U: r2(this.budget.U - res.chargeMW), A: r2(this.budget.A + observedMW) }
      this.discom = { ...this.discom, U: r2(this.discom.U - res.chargeMW), A: r2(this.discom.A + observedMW) }
      this.trusted.add(group)
      this.reservations.delete(opId)
      return {
        ...base,
        result: 'CONSISTENT',
        detail: `Within MDC. Moved to proven impact; ${group} now charged at expected value.`,
        before,
        after: { ...this.budget },
      }
    }
    return {
      ...base,
      result: 'NOT CONTRADICTED',
      detail: `Change below MDC cannot be proven at feeder level. Stays in U.`,
      before,
      after: { ...this.budget },
    }
  }
}
