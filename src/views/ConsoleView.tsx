import { FileWarning, KeyRound, RotateCcw, Send, Terminal } from 'lucide-react'
import { type Incident, IncidentReport } from '../components/IncidentReport'
import { type ReactNode, useRef, useState } from 'react'
import { sign, short } from '../engine/crypto'
import { ledger } from '../engine/ledger'
import { COHORTS, FEEDER, availableMW, cohortById, expectedDeltaMW, mw, trustGroupOf } from '../engine/model'
import {
  Gateway,
  type GatewayResult,
  GridAuthority,
  type IssueResult,
  KEYS,
  type ReconcileResult,
  ROLES,
  type SignedOperation,
  type SignedToken,
  keyFingerprint,
  makeOperation,
  signOperation,
} from '../engine/protocol'
import { Button, Card, Checks, Json, Label, Pill, cx } from '../components/ui'
import { BudgetBar } from '../components/viz'

type Attack = 'none' | 'forge' | 'tamper' | 'replay' | 'expired' | 'mismatch'

const ATTACKS: { id: Attack; label: string; hint: string }[] = [
  { id: 'none', label: 'None · honest request', hint: 'Normal path through both authorities.' },
  { id: 'forge', label: 'Forge the Grid Token', hint: 'Token signed with an attacker key.' },
  { id: 'tamper', label: 'Alter target after signing', hint: 'Payload changed in transit to 0%.' },
  { id: 'replay', label: 'Replay last packet', hint: 'Resend the last forwarded packet.' },
  { id: 'expired', label: 'Use an expired token', hint: 'Token validity already ended.' },
  { id: 'mismatch', label: 'Reuse token on another op', hint: 'Valid token, different operation.' },
]

const REASONS = ['Voltage management · DISCOM', 'Aggregator dispatch', 'Fleet maintenance window', 'Evening ramp preparation']

type Outcome = {
  so: SignedOperation
  st?: SignedToken
  issue?: IssueResult
  gw: GatewayResult
}

export function ConsoleView() {
  const ga = useRef(new GridAuthority())
  const gw = useRef(new Gateway())
  const last = useRef<{ so: SignedOperation; st?: SignedToken } | null>(null)

  const [cohortId, setCohortId] = useState('G4')
  const [target, setTarget] = useState(90)
  const [reason, setReason] = useState(REASONS[0])
  const [requestToken, setRequestToken] = useState(true)
  const [coSign, setCoSign] = useState(false)
  const [attack, setAttack] = useState<Attack>('none')
  const [out, setOut] = useState<Outcome | null>(null)
  const [evidence, setEvidence] = useState<ReconcileResult | null>(null)
  const [incident, setIncident] = useState<Incident | null>(null)
  const [showReport, setShowReport] = useState(false)
  const [, force] = useState(0)

  const c = cohortById(cohortId)
  const changePct = 100 - target
  const needsSecondKey = changePct > FEEDER.xPct

  const reset = () => {
    ga.current = new GridAuthority()
    gw.current = new Gateway()
    last.current = null
    setOut(null)
    setEvidence(null)
    setIncident(null)
    setShowReport(false)
    setAttack('none')
    force((n) => n + 1)
  }

  const submit = () => {
    if (attack === 'replay') {
      if (!last.current) return
      const { so, st } = last.current
      const res = gw.current.check(so, st)
      ledger.append('Gateway', res.verdict, `${so.op.opId} · replayed packet · ${res.reason}`)
      setOut({ so, st, gw: res })
      setEvidence(null)
      setIncident(null)
      setShowReport(false)
      return
    }

    let so = signOperation(makeOperation(cohortId, 100, target, reason))
    let st: SignedToken | undefined
    let issue: IssueResult | undefined

    // A forging attacker cannot obtain a real Grid Token, so it never asks the Grid Authority.
    if (requestToken && attack !== 'forge') {
      issue = ga.current.issue(so, { coSign, validForMs: attack === 'expired' ? -60_000 : undefined })
      ledger.append('Grid Authority', issue.issued ? 'TOKEN ISSUED' : 'TOKEN REFUSED', `${so.op.opId} · ${issue.reason}`)
      st = issue.token
    }

    if (attack === 'forge') {
      const base = {
        opId: so.op.opId,
        cohortId,
        prevPct: 100,
        targetPct: target,
        policyVersion: FEEDER.policyVersion,
        direction: 'down' as const,
        reservedMW: 0.01,
        basis: 'expected' as const,
        nonce: 'a77ac4e2f00d1e55',
        notBefore: Date.now() - 1000,
        notAfter: Date.now() + 600_000,
      }
      const token = { ...base, reservedMW: 0.01 }
      st = { token, gridSig: sign(token, KEYS.attacker), independentSig: sign(token, KEYS.attacker) }
    }
    if (attack === 'tamper') {
      so = { ...so, op: { ...so.op, targetPct: 0 } }
    }
    if (attack === 'mismatch' && last.current?.st) {
      st = last.current.st
    }

    const res = gw.current.check(so, st)
    ledger.append('Gateway', res.verdict, `${so.op.opId} · ${cohortId} 100%→${so.op.targetPct}% · ${res.reason}`)
    if (res.verdict === 'FORWARDED') {
      last.current = { so, st }
    } else if (issue?.issued && ga.current.release(so.op.opId)) {
      ledger.append('Grid Authority', 'RESERVATION LAPSED', `${so.op.opId} · token never used, no grid impact`)
    }
    setOut({ so, st, issue, gw: res })
    setEvidence(null)
    setIncident(null)
    setShowReport(false)
  }

  const reportEvidence = (kind: 'match' | 'contradict') => {
    if (!out || out.gw.verdict !== 'FORWARDED') return
    const opId = out.so.op.opId
    const r = ga.current.reservationOf(opId)
    if (!r) return
    const cohort = cohortById(r.cohortId)
    const observed = kind === 'match' ? r.expectedMW : availableMW(cohort) * (out.so.op.prevPct / 100)
    const result = ga.current.reconcile(opId, observed)
    if (!result) return
    ledger.append('Reconcile', result.result, `${opId} · expected ${mw(result.expectedMW)} observed ${mw(result.observedMW)} · ${result.detail}`)
    setEvidence(result)
    if (result.result === 'DISCREPANT') {
      const group = trustGroupOf(cohort)
      setIncident({
        id: `INC-F07-${opId.replace('OP-', '')}`,
        detectedAt: new Date().toLocaleTimeString('en-IN', { hour12: false }),
        node: `${FEEDER.name} · ${FEEDER.substation}`,
        trustGroup: group,
        sites: `${cohort.homes} homes · ${cohort.area} (${cohort.id})`,
        expectedMW: result.expectedMW,
        observedMW: result.observedMW,
        mdcMW: result.mdcMW,
        evidenceSource: 'Feeder SCADA, 15-min interval (utility-owned)',
        history: [
          {
            op: opId,
            decision: 'Forwarded',
            detail: `${cohort.id} ${out.so.op.prevPct}%→${out.so.op.targetPct}% · ${out.issue?.reason ?? 'token issued'}`,
          },
        ],
        containment: [
          `A charged at the observed ${mw(result.observedMW)}, not the expected ${mw(result.expectedMW)}`,
          `${group} frozen: every further command needs the Independent Reviewer key`,
          'Emergency path stays open',
          'Unfreeze needs a quorum review plus a Consistent test operation',
        ],
      })
    }
  }

  const b = ga.current.budget

  return (
    <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
      <div className="space-y-4">
        <Card title="Compose a command" icon={<Terminal size={15} />}>
          <div className="space-y-4">
            <Field label="Target group">
              <select
                value={cohortId}
                onChange={(e) => setCohortId(e.target.value)}
                className="w-full rounded-sm border border-ink/20 bg-white px-2 py-1.5 text-sm"
              >
                {COHORTS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.id} · {g.area} · {g.vendor} {g.firmware} · {g.homes} homes
                  </option>
                ))}
              </select>
            </Field>

            <Field label={`Export limit: 100% → ${target}%`}>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                className="w-full accent-ink"
              />
              <div className="mt-1 flex justify-between font-mono text-[11px] text-ink/60">
                <span>Expected ↓ {mw(expectedDeltaMW(c, 100, target))}</span>
                <span>Worst case {mw(availableMW(c))}</span>
              </div>
            </Field>

            <Field label="Reason">
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-sm border border-ink/20 bg-white px-2 py-1.5 text-sm"
              >
                {REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>

            <div className="space-y-2">
              <Toggle checked={requestToken} onChange={setRequestToken} label="Request Grid Token from DISCOM" />
              <Toggle
                checked={coSign}
                onChange={setCoSign}
                label="Independent Reviewer co-signs"
                hint={needsSecondKey ? `Required: ${changePct}% change exceeds ${FEEDER.xPct}%` : `Not needed for ≤${FEEDER.xPct}% change`}
                emphasis={needsSecondKey && !coSign}
              />
            </div>

            <Field label="Attack simulation">
              <div className="space-y-1">
                {ATTACKS.map((a) => {
                  const disabled = (a.id === 'replay' || a.id === 'mismatch') && !last.current
                  return (
                    <label
                      key={a.id}
                      className={cx(
                        'flex cursor-pointer items-start gap-2 rounded-sm border px-2.5 py-1.5 text-[13px]',
                        attack === a.id ? 'border-ink' : 'border-ink/10 hover:border-ink/30',
                        disabled && 'cursor-not-allowed opacity-40',
                      )}
                    >
                      <input
                        type="radio"
                        name="attack"
                        className="mt-1 accent-ink"
                        checked={attack === a.id}
                        disabled={disabled}
                        onChange={() => setAttack(a.id)}
                      />
                      <span>
                        <span className="font-medium">{a.label}</span>
                        <span className="block text-xs text-ink/60">{a.hint}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </Field>

            <div className="flex gap-2">
              <Button onClick={submit} className="flex-1">
                <Send size={14} /> Sign and send
              </Button>
              <Button variant="ghost" onClick={reset}>
                <RotateCcw size={14} /> Reset
              </Button>
            </div>
          </div>
        </Card>

        <Card title="Key registry on the gateway" icon={<KeyRound size={15} />}>
          <ul className="space-y-2 text-[13px]">
            {ROLES.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3">
                <span>
                  <span className="font-medium">{r.name}</span>
                  <span className="block text-xs text-ink/60">{r.holder}</span>
                </span>
                <code className="font-mono text-[11px] text-ink/70">{keyFingerprint(r.id)}</code>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink/55">Ed25519 keys generated in this browser session. Private keys never reach the gateway.</p>
        </Card>
      </div>

      <div className="min-w-0 space-y-4">
        <Card title="Budgets held by the Grid Authority · both must admit">
          <Label>Feeder F-07</Label>
          <div className="mt-1.5">
            <BudgetBar budget={b} />
          </div>
          <div className="mt-4">
            <Label>DISCOM North circle · shared by all feeders</Label>
          </div>
          <div className="mt-1.5">
            <BudgetBar budget={ga.current.discom} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {[...new Set(COHORTS.map(trustGroupOf))].map((g) => (
              <span key={g} className="inline-flex items-center gap-1.5">
                <span className="text-ink/70">{g}</span>
                {ga.current.frozen.has(g) ? (
                  <Pill tone="alert">frozen</Pill>
                ) : ga.current.trusted.has(g) ? (
                  <Pill tone="ok">proven</Pill>
                ) : (
                  <Pill tone="neutral">unproven · worst case</Pill>
                )}
              </span>
            ))}
          </div>
        </Card>

        {!out && (
          <div className="rounded-md border border-dashed border-ink/25 px-6 py-14 text-center text-sm text-ink/60">
            Compose a command and press <span className="font-medium text-ink">Sign and send</span>. Try an honest request first,
            then replay it.
          </div>
        )}

        {out && (
          <div className="rise space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-ink/12 px-4 py-3">
              <div>
                <Label>Gateway verdict · {out.so.op.opId}</Label>
                <div className="mt-1 text-sm text-ink/75">{out.gw.reason}</div>
              </div>
              <Pill tone={out.gw.verdict === 'FORWARDED' ? 'ok' : 'alert'} size="lg">
                {out.gw.verdict}
              </Pill>
            </div>

            {out.issue && (
              <Card title="Grid Authority decision">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <Pill tone={out.issue.issued ? 'ok' : 'alert'}>{out.issue.issued ? 'Token issued' : 'Token refused'}</Pill>
                  <span className="text-ink/75">{out.issue.reason}</span>
                </div>
                <div className="mt-2 font-mono text-xs text-ink/60">
                  Risk tier {out.issue.risk} · charge basis {out.issue.basis} · ΔP {mw(out.issue.chargeMW)}
                </div>
              </Card>
            )}

            {out.gw.verdict === 'FORWARDED' && (
              <Card title="Meter evidence · 15-minute feeder SCADA interval">
                {!evidence ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="max-w-md text-sm text-ink/70">
                      The device says it executed. What does the utility meter show? Pick an outcome to reconcile this operation.
                    </p>
                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={() => reportEvidence('match')}>
                        Meter matches
                      </Button>
                      <Button variant="ghost" onClick={() => reportEvidence('contradict')}>
                        Meter contradicts
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="rise space-y-2">
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <Pill tone={evidence.result === 'CONSISTENT' ? 'ok' : evidence.result === 'DISCREPANT' ? 'alert' : 'neutral'}>
                        {evidence.result}
                      </Pill>
                      <span className="text-ink/75">{evidence.detail}</span>
                    </div>
                    <div className="font-mono text-xs text-ink/60">
                      Expected {mw(evidence.expectedMW)} · observed {mw(evidence.observedMW)} · MDC {mw(evidence.mdcMW)}
                    </div>
                    {incident && !showReport && (
                      <Button className="mt-1" onClick={() => setShowReport(true)}>
                        <FileWarning size={14} /> View incident report
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            )}

            {incident && showReport && <IncidentReport incident={incident} onClose={() => setShowReport(false)} />}

            <Card title="Gateway checks">
              <Checks checks={out.gw.checks} />
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label>Signed operation</Label>
                <div className="mt-1">
                  <Json value={{ ...out.so.op, commandSig: short(out.so.commandSig, 16) }} />
                </div>
              </div>
              <div>
                <Label>Grid Token</Label>
                <div className="mt-1">
                  {out.st ? (
                    <Json
                      value={{
                        ...out.st.token,
                        gridSig: short(out.st.gridSig, 16),
                        independentSig: out.st.independentSig ? short(out.st.independentSig, 16) : undefined,
                      }}
                    />
                  ) : (
                    <div className="rounded-sm bg-ink/[0.04] p-3 font-mono text-xs text-ink/50">none attached</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="mt-1.5">{children}</div>
    </div>
  )
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
  emphasis,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  hint?: string
  emphasis?: boolean
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
      <input type="checkbox" className="mt-0.5 accent-ink" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className={cx('block text-xs', emphasis ? 'font-medium text-ink' : 'text-ink/60')}>{emphasis && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-signal align-middle" />}{hint}</span>}
      </span>
    </label>
  )
}
