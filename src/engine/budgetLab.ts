import { type Budget, FEEDER, availableBudget, mw, r2 } from './model'

/**
 * Worked example: compromised firmware in the Vendor A · fw 3.2 group.
 * Each operation commands 400 homes from 100 % to 80 % export.
 * Expected decrease 0.19 MW. The firmware actually goes to 0 % (0.96 MW) and reports 80 %.
 */
export const LAB = {
  homes: 400,
  kwPerHome: 2.4,
  commandPct: 80,
  groupMW: 0.96,
  expectedMW: 0.192,
  actualMW: 0.96,
  L: FEEDER.limitDownMW,
  w: FEEDER.w,
  mdc: FEEDER.mdcMW,
}

export type OpStatus = { id: string; area: string; status: string; tone: 'ok' | 'alert' | 'neutral' }

export type LabFrame = {
  time: string
  title: string
  narrative: string
  c: { believed: number; actual: number; ops: OpStatus[]; note: string }
  e: { budget: Budget; actual: number; ops: OpStatus[]; note: string; frozen: boolean }
}

const areas = ['Block North', 'Block Central', 'Block South']
const opIds = ['OP-1', 'OP-2', 'OP-3']

function framesFor(): LabFrame[] {
  const { expectedMW: exp, actualMW: act, w, L, groupMW } = LAB
  const need = r2(w * groupMW)
  const empty: Budget = { L, A: 0, U: 0, w }
  const afterOp1: Budget = { L, A: 0, U: groupMW, w }
  const afterEvidence: Budget = { L, A: act, U: 0, w }
  const op = (i: number, status: string, tone: OpStatus['tone']): OpStatus => ({ id: opIds[i], area: areas[i], status, tone })

  return [
    {
      time: '10:55',
      title: 'Starting point',
      narrative: `Feeder F-07 can absorb at most ${mw(L)} of export decrease. Vendor A · fw 3.2 has no proven record on this feeder. Its firmware is compromised: it will go to 0 % and report 80 %.`,
      c: { believed: 0, actual: 0, ops: [], note: 'Static cap with reservation. Trusts device acknowledgements.' },
      e: { budget: empty, actual: 0, ops: [], note: 'Evidence-based budget. Unproven groups pay worst case.', frozen: false },
    },
    {
      time: '11:00',
      title: 'OP-1: 400 homes to 80 %',
      narrative: `Expected decrease ${mw(exp)}. The firmware drops to 0 %, so the feeder actually loses ${mw(act)}.`,
      c: {
        believed: exp,
        actual: act,
        ops: [op(0, 'ADMITTED · device says done', 'neutral')],
        note: `Counts ${mw(exp)} against the cap.`,
      },
      e: {
        budget: afterOp1,
        actual: act,
        ops: [op(0, 'ADMITTED · worst case reserved', 'neutral')],
        note: `Unproven group: charged ${mw(groupMW)} (w·ΔP = ${mw(need)} ≤ ${mw(L)}).`,
        frozen: false,
      },
    },
    {
      time: '11:05',
      title: 'OP-2: next 400 homes',
      narrative: 'The attacker sends the next command before any meter evidence can arrive.',
      c: {
        believed: 2 * exp,
        actual: 2 * act,
        ops: [op(0, 'ADMITTED · device says done', 'neutral'), op(1, 'ADMITTED · device says done', 'neutral')],
        note: `Believes ${mw(2 * exp)}. Within cap.`,
      },
      e: {
        budget: afterOp1,
        actual: act,
        ops: [op(0, 'ADMITTED · worst case reserved', 'neutral'), op(1, 'HOLD · awaiting evidence', 'alert')],
        note: `Needs ${mw(need)}, only ${mw(availableBudget(afterOp1))} available. Held.`,
        frozen: false,
      },
    },
    {
      time: '11:10',
      title: 'OP-3: last 400 homes',
      narrative: 'Config C is now past the physical limit and does not know it.',
      c: {
        believed: 3 * exp,
        actual: 3 * act,
        ops: [
          op(0, 'ADMITTED · device says done', 'neutral'),
          op(1, 'ADMITTED · device says done', 'neutral'),
          op(2, 'ADMITTED · device says done', 'neutral'),
        ],
        note: `Dashboard shows ${mw(3 * exp)}, within cap. Grid actually lost ${mw(3 * act)}.`,
      },
      e: {
        budget: afterOp1,
        actual: act,
        ops: [
          op(0, 'ADMITTED · worst case reserved', 'neutral'),
          op(1, 'HOLD · awaiting evidence', 'alert'),
          op(2, 'HOLD · awaiting evidence', 'alert'),
        ],
        note: 'Still held. Real impact stays at one group.',
        frozen: false,
      },
    },
    {
      time: '11:15',
      title: 'Feeder SCADA interval closes',
      narrative: `Expected ${mw(exp)}, observed ${mw(act)}. The gap of ${mw(act - exp)} is above the ${mw(LAB.mdc)} minimum detectable change.`,
      c: {
        believed: 3 * exp,
        actual: 3 * act,
        ops: [
          op(0, 'ADMITTED · device says done', 'neutral'),
          op(1, 'ADMITTED · device says done', 'neutral'),
          op(2, 'ADMITTED · device says done', 'neutral'),
        ],
        note: 'Meter data is not part of authorization. Violation undetected.',
      },
      e: {
        budget: afterEvidence,
        actual: act,
        ops: [
          op(0, 'DISCREPANT · charged at observed', 'alert'),
          op(1, 'REFUSED · frozen, needs 2nd key', 'alert'),
          op(2, 'REFUSED · frozen, needs 2nd key', 'alert'),
        ],
        note: 'Charged at what the grid shows. Vendor A · fw 3.2 frozen. Incident draft created for CERT-In review.',
        frozen: true,
      },
    },
  ]
}

export const LAB_FRAMES = framesFor()
