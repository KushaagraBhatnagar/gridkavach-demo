import { canonical, sha256, short, sign } from './crypto'
import { ledger } from './ledger'
import { type Budget, FEEDER, mw, r2 } from './model'
import {
  type Check,
  Gateway,
  GridAuthority,
  KEYS,
  type SignedOperation,
  type SignedToken,
  makeOperation,
  signOperation,
} from './protocol'

export type Tone = 'ok' | 'alert' | 'neutral'
export type Pillar = 'Verify' | 'Contain' | 'Reconcile'

export type Evidence = {
  expectedLabel: string
  expected: number
  observedLabel: string
  observed: number
  unit: 'MW' | 'kW'
  tolerance?: number
  toleranceLabel?: string
}

export type StepView = {
  title: string
  narrative: string
  verdict: { label: string; tone: Tone; detail: string }
  checks?: Check[]
  budget?: { before: Budget; after: Budget; discom?: { before: Budget; after: Budget } }
  evidence?: Evidence
  facts?: { k: string; v: string; tone?: Tone }[]
  payloads?: { label: string; json: unknown }[]
}

type Ctx = { ga: GridAuthority; gw: Gateway; mem: Record<string, unknown> }

export type Scenario = {
  id: string
  pillar: Pillar
  title: string
  question: string
  /** Which GridKavach control this scenario demonstrates. */
  control: string
  /** What a correct protective response looks like. */
  response: string
  steps: { title: string; run: (ctx: Ctx) => Promise<StepView> | StepView }[]
}

export const newCtx = (): Ctx => ({ ga: new GridAuthority(), gw: new Gateway(), mem: {} })

const toneOf = (v: string): Tone => (v === 'FORWARDED' ? 'ok' : 'alert')

const opPayload = (so: SignedOperation) => ({ label: 'Signed operation', json: { ...so.op, commandSig: short(so.commandSig, 16) } })
const tokenPayload = (st: SignedToken) => ({
  label: 'Grid Token',
  json: { ...st.token, gridSig: short(st.gridSig, 16), independentSig: st.independentSig ? short(st.independentSig, 16) : undefined },
})

function legitFlow(ctx: Ctx, cohortId: string, prev: number, target: number, reason: string) {
  const so = signOperation(makeOperation(cohortId, prev, target, reason))
  const ir = ctx.ga.issue(so)
  const res = ctx.gw.check(so, ir.token)
  return { so, ir, res }
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'stolen-key',
    pillar: 'Verify',
    title: 'Stolen vendor signing key',
    question: 'The attacker holds a perfectly valid vendor key. Does the command run?',
    control: 'Dual authorization: Command Authority + Grid Authority signatures on the exact operation',
    response: 'The stolen-key command is held, the forged token is rejected, and only the legitimate request is forwarded',
    steps: [
      {
        title: 'Attacker signs a curtailment with the stolen key',
        run: ({ gw }) => {
          const so = signOperation(makeOperation('G1', 100, 0, 'Unscheduled curtailment'))
          const res = gw.check(so, undefined)
          ledger.append('Gateway', res.verdict, `${so.op.opId} · G1 100%→0% · ${res.reason}`)
          return {
            title: 'Attacker signs a curtailment with the stolen key',
            narrative:
              'The command is signed with the real Command Authority key, so the signature verifies. A conventional system would execute it. GridKavach also needs a Grid Token from a separate authority.',
            verdict: { label: res.verdict, tone: toneOf(res.verdict), detail: res.reason },
            checks: res.checks,
            payloads: [opPayload(so)],
          }
        },
      },
      {
        title: 'Attacker forges the Grid Token',
        run: ({ gw }) => {
          const so = signOperation(makeOperation('G1', 100, 0, 'Unscheduled curtailment'))
          const now = Date.now()
          const token = {
            opId: so.op.opId,
            cohortId: 'G1',
            prevPct: 100,
            targetPct: 0,
            policyVersion: FEEDER.policyVersion,
            direction: 'down' as const,
            reservedMW: 0.1,
            basis: 'expected' as const,
            nonce: 'f0rged00aa11bb22',
            notBefore: now - 1000,
            notAfter: now + 600_000,
          }
          const st: SignedToken = { token, gridSig: sign(token, KEYS.attacker), independentSig: sign(token, KEYS.attacker) }
          const res = gw.check(so, st)
          ledger.append('Gateway', res.verdict, `${so.op.opId} · forged token · ${res.reason}`)
          return {
            title: 'Attacker forges the Grid Token',
            narrative:
              'The attacker builds a token and signs it with their own key. The gateway only trusts the Grid Authority public key, so the forgery fails on the third check.',
            verdict: { label: res.verdict, tone: toneOf(res.verdict), detail: res.reason },
            checks: res.checks,
            payloads: [tokenPayload(st)],
          }
        },
      },
      {
        title: 'Legitimate DISCOM request',
        run: (ctx) => {
          const { so, ir, res } = legitFlow(ctx, 'G1', 100, 90, 'Voltage management · DISCOM request')
          ledger.append('Grid Authority', ir.issued ? 'TOKEN ISSUED' : 'TOKEN REFUSED', `${so.op.opId} · ${ir.reason}`)
          ledger.append('Gateway', res.verdict, `${so.op.opId} · G1 100%→90%`)
          return {
            title: 'Legitimate DISCOM request',
            narrative:
              'The same pipeline, used properly. The Grid Authority checks context and headroom, reserves budget, and signs a token bound to this exact operation. Vendor A has no proven record yet, so it is charged at worst case.',
            verdict: { label: res.verdict, tone: toneOf(res.verdict), detail: res.reason },
            checks: res.checks,
            budget: { before: ir.before, after: ir.after, discom: { before: ir.discomBefore, after: ir.discomAfter } },
            payloads: ir.token ? [opPayload(so), tokenPayload(ir.token)] : [opPayload(so)],
          }
        },
      },
    ],
  },
  {
    id: 'replay',
    pillar: 'Verify',
    title: 'Replay and expired permission',
    question: 'Can an old, genuine approval be reused?',
    control: 'Single-use nonce and short validity window on every Grid Token',
    response: 'The replayed packet and the expired token are both rejected',
    steps: [
      {
        title: 'Genuine operation executes once',
        run: (ctx) => {
          const flow = legitFlow(ctx, 'G4', 100, 90, 'Evening ramp preparation')
          ctx.mem.flow = flow
          ledger.append('Gateway', flow.res.verdict, `${flow.so.op.opId} · G4 100%→90%`)
          return {
            title: 'Genuine operation executes once',
            narrative: 'A normal, fully authorised command. The gateway records the token nonce as consumed.',
            verdict: { label: flow.res.verdict, tone: toneOf(flow.res.verdict), detail: flow.res.reason },
            checks: flow.res.checks,
            payloads: flow.ir.token ? [tokenPayload(flow.ir.token)] : [],
          }
        },
      },
      {
        title: 'The same signed packet is replayed',
        run: (ctx) => {
          const flow = ctx.mem.flow as ReturnType<typeof legitFlow> | undefined
          if (!flow) throw new Error('Run step 1 first')
          const res = ctx.gw.check(flow.so, flow.ir.token)
          ledger.append('Gateway', res.verdict, `${flow.so.op.opId} · replay attempt`)
          return {
            title: 'The same signed packet is replayed',
            narrative: 'Every signature is still valid. The packet is rejected because its nonce was already used.',
            verdict: { label: res.verdict, tone: toneOf(res.verdict), detail: res.reason },
            checks: res.checks,
          }
        },
      },
      {
        title: 'A token used after it expired',
        run: (ctx) => {
          const so = signOperation(makeOperation('G4', 100, 95, 'Delayed dispatch'))
          const ir = ctx.ga.issue(so, { validForMs: -60_000 })
          const res = ctx.gw.check(so, ir.token)
          ledger.append('Gateway', res.verdict, `${so.op.opId} · expired token`)
          return {
            title: 'A token used after it expired',
            narrative:
              'Permissions are short-lived. A token held back and used later fails the validity window, so stolen approvals have a short shelf life.',
            verdict: { label: res.verdict, tone: toneOf(res.verdict), detail: res.reason },
            checks: res.checks,
          }
        },
      },
    ],
  },
  {
    id: 'double-spend',
    pillar: 'Contain',
    title: 'Two requests, one feeder budget',
    question: 'Each request fits the limit on its own. What about both together?',
    control: 'Shared feeder budget with reservation at token issuance',
    response: 'The second request is held because the same capacity cannot be spent twice',
    steps: [
      {
        title: 'Request A reserves headroom',
        run: (ctx) => {
          const { so, ir, res } = legitFlow(ctx, 'G1', 100, 85, 'Fleet operator curtailment')
          ledger.append('Grid Authority', 'TOKEN ISSUED', `${so.op.opId} · ${ir.reason}`)
          return {
            title: 'Request A reserves headroom',
            narrative:
              'The reservation is written when the token is issued, not when the command executes. Unproven Vendor A is charged at worst case: its full available power, 0.96 MW.',
            verdict: { label: res.verdict, tone: toneOf(res.verdict), detail: ir.reason },
            budget: { before: ir.before, after: ir.after, discom: { before: ir.discomBefore, after: ir.discomAfter } },
          }
        },
      },
      {
        title: 'Request B arrives in the same window',
        run: (ctx) => {
          const so = signOperation(makeOperation('G4', 100, 85, 'Aggregator dispatch'))
          const ir = ctx.ga.issue(so)
          ledger.append('Grid Authority', ir.issued ? 'TOKEN ISSUED' : 'HOLD', `${so.op.opId} · ${ir.reason}`)
          return {
            title: 'Request B arrives in the same window',
            narrative:
              'Request B would fit an empty feeder. It does not fit the headroom left after A. Because both requests draw on one shared ledger, the same capacity cannot be spent twice.',
            verdict: { label: ir.issued ? 'FORWARDED' : 'HOLD', tone: ir.issued ? 'ok' : 'alert', detail: ir.reason },
            budget: { before: ir.before, after: ir.after, discom: { before: ir.discomBefore, after: ir.discomAfter } },
          }
        },
      },
    ],
  },
  {
    id: 'discom',
    pillar: 'Contain',
    title: 'Feeder has room, DISCOM does not',
    question: 'Each feeder looks fine on its own. What about the whole circle?',
    control: 'Two-level containment: feeder budget and DISCOM budget must both admit',
    response: 'The request is held at the DISCOM level even though the feeder has room',
    steps: [
      {
        title: 'Evening peak: other feeders hold reservations',
        run: (ctx) => {
          const { before, after } = ctx.ga.loadOtherFeeders(1.2)
          ledger.append('Grid Authority', 'DISCOM LOAD', `Other feeders reserve +1.20 MW unproven · DISCOM available ${mw(after.L - after.A - after.w * after.U)}`)
          return {
            title: 'Evening peak: other feeders hold reservations',
            narrative:
              'Aggregators on other feeders in the same circle have commands in flight that meters have not yet proven. Feeder F-07 itself is untouched, but the DISCOM node now has little headroom left.',
            verdict: { label: 'DISCOM LOADED', tone: 'neutral', detail: 'Feeder F-07 still has its full 2.00 MW' },
            budget: { before: { ...ctx.ga.budget }, after: { ...ctx.ga.budget }, discom: { before, after } },
          }
        },
      },
      {
        title: 'Request fits F-07 but not the DISCOM',
        run: (ctx) => {
          const so = signOperation(makeOperation('G4', 100, 85, 'Aggregator dispatch'))
          const ir = ctx.ga.issue(so)
          ledger.append('Grid Authority', ir.issued ? 'TOKEN ISSUED' : 'HOLD', `${so.op.opId} · ${ir.reason}`)
          return {
            title: 'Request fits F-07 but not the DISCOM',
            narrative:
              'The feeder check passes on its own. The same reservation must also fit the DISCOM budget, which is shared by every feeder. It does not, so the operation is held. Many small, locally safe commands cannot add up to an unsafe total.',
            verdict: { label: ir.issued ? 'FORWARDED' : 'HOLD', tone: ir.issued ? 'ok' : 'alert', detail: ir.reason },
            budget: { before: ir.before, after: ir.after, discom: { before: ir.discomBefore, after: ir.discomAfter } },
          }
        },
      },
    ],
  },
  {
    id: 'drift',
    pillar: 'Contain',
    title: 'Silent trip-setting change',
    question: 'Power looks normal. Has anything changed?',
    control: 'Configuration read-back hashed against an approved baseline',
    response: 'Drift is flagged and further changes need the Independent Reviewer key',
    steps: [
      {
        title: 'Scheduled read-back matches the baseline',
        run: async () => {
          const baseline = { underFreqTripHz: 47.5, overFreqTripHz: 52.0, rideThrough: 'enabled', exportLimitPct: 100 }
          const h = await sha256(canonical(baseline))
          ledger.append('Grid Authority', 'READ-BACK MATCHED', `G2 config ${short(h)}`)
          return {
            title: 'Scheduled read-back matches the baseline',
            narrative: 'Grid-facing settings are read back and hashed against the approved, versioned baseline.',
            verdict: { label: 'MATCHED', tone: 'ok', detail: `Config hash ${short(h)} equals baseline` },
            facts: [
              { k: 'Under-frequency trip', v: '47.5 Hz' },
              { k: 'Ride-through', v: 'enabled' },
              { k: 'Feeder output change', v: '0.00 MW' },
            ],
          }
        },
      },
      {
        title: 'Settings changed without approval',
        run: async () => {
          const baseline = { underFreqTripHz: 47.5, overFreqTripHz: 52.0, rideThrough: 'enabled', exportLimitPct: 100 }
          const current = { underFreqTripHz: 49.5, overFreqTripHz: 52.0, rideThrough: 'disabled', exportLimitPct: 100 }
          const [hb, hc] = await Promise.all([sha256(canonical(baseline)), sha256(canonical(current))])
          ledger.append('Grid Authority', 'CONFIG DRIFT', `G2 ${short(hb)} → ${short(hc)} · second key required`)
          return {
            title: 'Settings changed without approval',
            narrative:
              'Output is unchanged, so energy data shows nothing. But 400 inverters would now disconnect together at a small frequency dip. Read-back catches the drift and the group now needs the Independent Reviewer key for any change. Read-back detects misconfiguration and drift; it does not prove firmware is honest.',
            verdict: { label: 'DRIFT', tone: 'alert', detail: `Hash ${short(hc)} ≠ baseline ${short(hb)}` },
            facts: [
              { k: 'Under-frequency trip', v: '47.5 → 49.5 Hz', tone: 'alert' },
              { k: 'Ride-through', v: 'enabled → disabled', tone: 'alert' },
              { k: 'Feeder output change', v: '0.00 MW' },
            ],
          }
        },
      },
    ],
  },
  {
    id: 'load-rise',
    pillar: 'Reconcile',
    title: 'Household load rises',
    question: 'Export dropped. Is it an attack?',
    control: 'Bound test against utility meter data',
    response: 'No false alarm for a load rise; a real contradiction is flagged',
    steps: [
      {
        title: 'AC switched on at 13:00, no command active',
        run: () => {
          ledger.append('Reconcile', 'NOT CONTRADICTED', 'Site 1187 · export 1.8 → −0.6 kW · no alarm')
          return {
            title: 'AC switched on at 13:00, no command active',
            narrative:
              'Export fell from 1.8 kW to an import of 0.6 kW. Export equals generation minus load, so a rising load explains it. The bound test only asks whether export exceeds possible generation. It does not, so there is no alarm.',
            verdict: { label: 'NOT CONTRADICTED', tone: 'neutral', detail: 'No false alarm. Feeder change 0.06 MW is below MDC.' },
            evidence: {
              expectedLabel: 'Max possible export (generation)',
              expected: 2.4,
              observedLabel: 'Observed export',
              observed: -0.6,
              unit: 'kW',
            },
          }
        },
      },
      {
        title: 'Inverter claims 0% export, meter disagrees',
        run: () => {
          ledger.append('Reconcile', 'CONTRADICTED', 'Site 2240 · claims 0% export · meter shows 1.1 kW')
          return {
            title: 'Inverter claims 0% export, meter disagrees',
            narrative:
              'The device reports it is curtailed to zero export, yet the utility net meter shows 1.1 kW leaving the house. This needs no load model: export above the commanded limit is a contradiction.',
            verdict: { label: 'CONTRADICTED', tone: 'alert', detail: 'Device report contradicted by utility meter' },
            evidence: {
              expectedLabel: 'Commanded export limit',
              expected: 0,
              observedLabel: 'Observed export',
              observed: 1.1,
              unit: 'kW',
              tolerance: 0.1,
              toleranceLabel: 'meter tolerance',
            },
          }
        },
      },
    ],
  },
  {
    id: 'late-data',
    pillar: 'Reconcile',
    title: 'Meter data arrives late',
    question: 'No evidence yet. Is the operation a success?',
    control: 'Evidence states: Pending is never treated as success',
    response: 'The reservation stays until evidence arrives; missing data is monitored for suppression',
    steps: [
      {
        title: 'Operation forwarded at 11:00',
        run: (ctx) => {
          const { so, ir, res } = legitFlow(ctx, 'G4', 100, 90, 'Scheduled curtailment')
          ledger.append('Gateway', res.verdict, `${so.op.opId} · G4 100%→90%`)
          return {
            title: 'Operation forwarded at 11:00',
            narrative: 'The device acknowledges execution. Its reservation sits in U, the unproven counter.',
            verdict: { label: res.verdict, tone: toneOf(res.verdict), detail: ir.reason },
            budget: { before: ir.before, after: ir.after, discom: { before: ir.discomBefore, after: ir.discomAfter } },
          }
        },
      },
      {
        title: 'Evidence window closes with no data',
        run: (ctx) => {
          ledger.append('Reconcile', 'PENDING', 'G4 · feeder has no SCADA · awaiting smart-meter batch (assumed 8–12 h)')
          const b = { ...ctx.ga.budget }
          const d = { ...ctx.ga.discom }
          return {
            title: 'Evidence window closes with no data',
            narrative:
              'This feeder has no SCADA. Delayed reconciliation depends on utility telemetry availability; this demo assumes an 8–12 hour smart-meter collection window. A device acknowledgement is not proof, so the status is Pending and the reserved capacity is not released.',
            verdict: { label: 'PENDING', tone: 'neutral', detail: 'Stays in U. Budget not released.' },
            budget: { before: b, after: b, discom: { before: d, after: d } },
            facts: [
              { k: 'Device acknowledgement', v: 'received' },
              { k: 'Independent evidence', v: 'not yet available' },
              { k: 'Expected evidence', v: 'Smart-meter batch, assumed 8–12 h' },
            ],
          }
        },
      },
      {
        title: 'Is the missing data suspicious?',
        run: () => {
          ledger.append('Reconcile', 'NO SUPPRESSION SIGNAL', 'G4 missing 3.1% vs baseline 3.0% ± 1.2%')
          return {
            title: 'Is the missing data suspicious?',
            narrative:
              'Some missing meter data is normal. An alert fires only if missing data rises well above baseline, or concentrates on the commanded sites, which would suggest evidence suppression.',
            verdict: { label: 'NORMAL GAP', tone: 'neutral', detail: 'Missing rate within baseline. No alert.' },
            facts: [
              { k: 'Missing on commanded sites', v: '3.1 %' },
              { k: 'Feeder baseline', v: '3.0 % ± 1.2 %' },
              { k: 'Alert threshold', v: 'baseline + 3σ, or correlated with commands' },
            ],
          }
        },
      },
    ],
  },
  {
    id: 'earning-trust',
    pillar: 'Reconcile',
    title: 'Earning trust',
    question: 'Should a group with a proven record pay the same as an unknown one?',
    control: 'Evidence-earned trust: a Consistent meter result moves a group from worst-case to expected-value charging',
    response: 'After one verified test operation the same honest request reserves half the capacity',
    steps: [
      {
        title: 'Honest request from an unproven group',
        run: (ctx) => {
          const so = signOperation(makeOperation('G1', 100, 50, 'Planned test curtailment'))
          const ir = ctx.ga.issue(so, { coSign: true })
          ctx.mem.trustOp = so.op.opId
          ctx.mem.unprovenNeed = r2(ctx.ga.budget.w * ir.chargeMW)
          ledger.append('Grid Authority', ir.issued ? 'TOKEN ISSUED' : 'HOLD', `${so.op.opId} · ${ir.reason}`)
          return {
            title: 'Honest request from an unproven group',
            narrative:
              'Vendor A · fw 3.2 has no record on this feeder, so the Grid Authority charges its worst case: the full available power of the 400 homes. A 50% change also carries the Independent Reviewer co-signature.',
            verdict: { label: ir.issued ? 'RESERVED' : 'HOLD', tone: ir.issued ? 'ok' : 'alert', detail: ir.reason },
            budget: { before: ir.before, after: ir.after, discom: { before: ir.discomBefore, after: ir.discomAfter } },
            facts: [
              { k: 'Charge basis', v: `worst case · ${mw(ir.chargeMW)}` },
              { k: 'Weighted reservation w × U', v: mw(ctx.ga.budget.w * ir.chargeMW), tone: 'alert' },
            ],
          }
        },
      },
      {
        title: 'Feeder meter confirms the test operation',
        run: (ctx) => {
          const opId = ctx.mem.trustOp as string | undefined
          if (!opId) throw new Error('Run step 1 first')
          const res = ctx.ga.reservationOf(opId)!
          const rec = ctx.ga.reconcile(opId, res.expectedMW)!
          ledger.append('Reconcile', rec.result, `${opId} · expected ${mw(rec.expectedMW)} observed ${mw(rec.observedMW)} · ${rec.detail}`)
          return {
            title: 'Feeder meter confirms the test operation',
            narrative:
              'The 15-minute SCADA reading matches the expected decrease within the minimum detectable change. The impact moves from U to A at the observed value, and the group is now proven.',
            verdict: { label: rec.result, tone: rec.result === 'CONSISTENT' ? 'ok' : 'alert', detail: rec.detail },
            budget: { before: rec.before, after: rec.after },
            evidence: { expectedLabel: 'Expected decrease', expected: rec.expectedMW, observedLabel: 'Feeder meter', observed: rec.observedMW, unit: 'MW', tolerance: rec.mdcMW, toleranceLabel: 'minimum detectable change' },
          }
        },
      },
      {
        title: 'The same request, now from a proven group',
        run: (ctx) => {
          const so = signOperation(makeOperation('G2', 100, 50, 'Planned curtailment'))
          const ir = ctx.ga.issue(so, { coSign: true })
          const proven = r2(ctx.ga.budget.w * ir.chargeMW)
          const unproven = ctx.mem.unprovenNeed as number
          ledger.append('Grid Authority', ir.issued ? 'TOKEN ISSUED' : 'HOLD', `${so.op.opId} · ${ir.reason}`)
          return {
            title: 'The same request, now from a proven group',
            narrative:
              'Another block with the same vendor and firmware asks for the same change. Because the trust group has a Consistent record, it is charged its expected impact instead of its worst case.',
            verdict: { label: ir.issued ? 'RESERVED' : 'HOLD', tone: ir.issued ? 'ok' : 'alert', detail: ir.reason },
            budget: { before: ir.before, after: ir.after, discom: { before: ir.discomBefore, after: ir.discomAfter } },
            facts: [
              { k: 'Reservation · unproven group', v: mw(unproven), tone: 'alert' },
              { k: 'Reservation · proven group', v: mw(proven) },
              { k: 'Capacity freed by evidence', v: mw(unproven - proven) },
            ],
          }
        },
      },
    ],
  },
]

export const fmtBudget = (b: Budget) =>
  `L ${mw(b.L)} · A ${mw(b.A)} · U ${mw(b.U)}`
