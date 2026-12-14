import { FileWarning, KeyRound, RotateCcw, Send, Terminal } from 'lucide-react'
import { type Incident, IncidentReport } from '../components/IncidentReport'
import { type ReactNode, useRef, useState } from 'react'
import { sign } from '../engine/crypto'
import { ledger } from '../engine/ledger'
import { COHORTS, FEEDER, availableBudget, availableMW, cohortById, expectedDeltaMW, mw, trustGroupOf } from '../engine/model'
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
import { PacketFlow } from '../components/PacketFlow'
import { Button, Card, Checks, Expander, Json, Label, Pill, VerdictBadge, cx } from '../components/ui'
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
  forged?: boolean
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
    setOut({ so, st, issue, gw: res, forged: attack === 'forge' })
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
        authorizedOperation: `${opId} · ${cohort.id} export limit ${out.so.op.prevPct}% → ${out.so.op.targetPct}% · ${out.issue?.reason ?? 'Grid Token issued'}`,
        evidenceQuality: `Feeder-level measurement; the gap is ${(Math.abs(result.observedMW - result.expectedMW) / result.mdcMW).toFixed(1)}× the minimum detectable change`,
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
  const group = trustGroupOf(c)
  const trusted = ga.current.trusted.has(group)
  const previewBasis = trusted ? expectedDeltaMW(c, 100, target) : availableMW(c)
  const previewNeed = FEEDER.w * previewBasis
  const preview = {
    expected: expectedDeltaMW(c, 100, target),
    basis: previewBasis,
    need: previewNeed,
    trusted,
    frozen: ga.current.frozen.has(group),
    feederOk: availableBudget(b) + 1e-9 >= previewNeed,
    discomOk: availableBudget(ga.current.discom) + 1e-9 >= previewNeed,
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
      <div className="space-y-4">
        <Card title="Compose a command" icon={<Terminal size={15} />}>
          <div className="space-y-4">
            <Field label="1 · Select device group">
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

            <Field label={`2 · Review operation: export limit 100% → ${target}%`}>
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

            <Field label="3 · Business justification">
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
              <Label>4 · Authorization requirements</Label>
              <Toggle checked={requestToken} onChange={setRequestToken} label="Request Grid Token from DISCOM" />
              <Toggle
                checked={coSign}
                onChange={setCoSign}
                label="Independent Reviewer co-signs"
                hint={needsSecondKey ? `Required: ${changePct}% change exceeds ${FEEDER.xPct}%` : `Not needed for ≤${FEEDER.xPct}% change`}
                emphasis={needsSecondKey && !coSign}
              />
            </div>

            <Field label="5 · Honest request or attack simulation">
              <div className="space-y-1">
                {ATTACKS.map((a) => {
                  const disabled = (a.id === 'replay' || a.id === 'mismatch') && !last.current
                  return (
                    <label
                      key={a.id}
                      className={cx(
                        'flex cursor-pointer items-start gap-2 rounded-sm border px-2.5 py-1.5 text-[15px]',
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
                <Send size={15} aria-hidden /> 6 · Sign and send
              </Button>
              <Button variant="ghost" onClick={reset}>
                <RotateCcw size={14} /> Reset
              </Button>
            </div>
          </div>
        </Card>

        <Card title="Key registry on the gateway" icon={<KeyRound size={15} />}>
          <ul className="space-y-2 text-[15px]">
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
          <p className="mt-3 text-sm text-ink/65">
            Ed25519 keys generated in this browser session. Private keys never reach the gateway. Roles are simulated in one browser;
            production requires separate organizations, keys and HSMs.
          </p>
        </Card>
      </div>

      <div className="min-w-0 space-y-4">
        <Card title="Impact preview · before you send">
          <dl className="grid gap-3 sm:grid-cols-3">
            <PreviewStat k="Expected impact" v={preview.expected} sub="If devices do what they report" />
            <PreviewStat k={preview.trusted ? 'Charge basis · proven group' : 'Worst-case basis · unproven group'} v={preview.basis} sub={preview.trusted ? 'Charged at expected value' : 'Full available power'} />
            <PreviewStat k="Weighted reservation w × basis" v={preview.need} sub={`${FEEDER.w} × ${preview.basis.toFixed(2)} MW`} />
          </dl>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <Pill tone={preview.feederOk ? 'ok' : 'alert'}>{preview.feederOk ? 'Feeder can admit' : 'Feeder would hold'}</Pill>
            <Pill tone={preview.discomOk ? 'ok' : 'alert'}>{preview.discomOk ? 'DISCOM can admit' : 'DISCOM would hold'}</Pill>
            {preview.frozen && <Pill tone="alert">Group frozen · needs reviewer key</Pill>}
            {needsSecondKey && <Pill tone={coSign ? 'ok' : 'alert'}>{coSign ? 'Reviewer co-sign attached' : 'Reviewer co-sign required'}</Pill>}
          </div>
        </Card>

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
            <Card title={`7 · Decision · ${out.so.op.opId}`}>
              <VerdictBadge tone={out.gw.verdict === 'FORWARDED' ? 'ok' : 'alert'} label={out.gw.verdict} detail={plainVerdict(out)} />
              <div className="mt-4">
                <PacketFlow
                  runKey={out.so.op.opId + out.gw.verdict + String(out.st?.token.nonce)}
                  stop={out.gw.verdict === 'FORWARDED' ? 'none' : out.issue && !out.issue.issued && out.gw.checks[1].status === 'fail' ? 'grid' : 'gateway'}
                  skippedGrid={out.forged}
                  reason={out.gw.reason}
                />
              </div>
              {out.issue && (
                <div className="mt-4 flex flex-wrap items-center gap-3 text-[15px]">
                  <Pill tone={out.issue.issued ? 'ok' : 'alert'}>{out.issue.issued ? 'Grid Token issued' : 'Grid Token refused'}</Pill>
                  <span className="text-ink/75">{out.issue.reason}</span>
                </div>
              )}
            </Card>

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

            <Expander label="Show technical details">
            <div className="space-y-4">
            <Card title="Gateway checks">
              <Checks checks={out.gw.checks} />
            </Card>

            {out.issue && (
              <dl className="grid gap-x-6 gap-y-2 rounded-md border border-ink/10 bg-white p-4 font-mono text-[15px] sm:grid-cols-2">
                <div><dt className="text-ink/55">Operation ID</dt><dd>{out.so.op.opId}</dd></div>
                <div><dt className="text-ink/55">Policy version</dt><dd>{out.so.op.policyVersion}</dd></div>
                <div><dt className="text-ink/55">Risk tier</dt><dd>{out.issue.risk}</dd></div>
                <div><dt className="text-ink/55">Charge basis</dt><dd>{out.issue.basis} · {mw(out.issue.chargeMW)}</dd></div>
                <div className="sm:col-span-2"><dt className="text-ink/55">Reservation calculation</dt><dd>w × ΔP = {FEEDER.w} × {out.issue.chargeMW.toFixed(2)} = {(FEEDER.w * out.issue.chargeMW).toFixed(2)} MW</dd></div>
                {out.st && <div className="sm:col-span-2"><dt className="text-ink/55">Validity window</dt><dd>{new Date(out.st.token.notBefore).toLocaleTimeString('en-IN', { hour12: false })} → {new Date(out.st.token.notAfter).toLocaleTimeString('en-IN', { hour12: false })}</dd></div>}
              </dl>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label>Signed operation</Label>
                <div className="mt-1">
                  <Json label="signed operation" value={{ ...out.so.op, commandSig: out.so.commandSig }} />
                </div>
              </div>
              <div>
                <Label>Grid Token</Label>
                <div className="mt-1">
                  {out.st ? (
                    <Json
                      value={{
                        ...out.st.token,
                        gridSig: out.st.gridSig,
                        independentSig: out.st.independentSig,
                      }}
                    />
                  ) : (
                    <div className="rounded-md bg-ink/[0.04] p-3 font-mono text-xs text-ink/55">None attached</div>
                  )}
                </div>
              </div>
            </div>
            </div>
            </Expander>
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
    <label className="flex cursor-pointer items-start gap-2.5 text-[15px]">
      <input type="checkbox" className="mt-0.5 accent-ink" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className={cx('block text-xs', emphasis ? 'font-medium text-ink' : 'text-ink/60')}>{emphasis && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-signal align-middle" />}{hint}</span>}
      </span>
    </label>
  )
}

function PreviewStat({ k, v, sub }: { k: string; v: number; sub: string }) {
  return (
    <div className="rounded-md border border-ink/10 px-3 py-2.5">
      <dt className="text-sm text-ink/70">{k}</dt>
      <dd className="font-mono text-xl">{v.toFixed(2)} MW</dd>
      <div className="text-xs text-ink/55">{sub}</div>
    </div>
  )
}

function plainVerdict(o: Outcome): string {
  const r = o.gw.reason
  if (o.gw.verdict === 'FORWARDED') return 'Both authorities signed this exact operation, so the gateway forwarded it to the inverters.'
  if (/already been used/.test(r)) return 'Rejected: this exact packet was already used once. Replays are blocked.'
  if (/forged|modified/i.test(r)) return 'Rejected: the Grid Token is not signed by the real Grid Authority.'
  if (/Command signature invalid|altered/.test(r)) return 'Rejected: the command was changed after it was signed.'
  if (/expired|not yet valid/.test(r)) return 'Rejected: the Grid Token is outside its validity window.'
  if (/does not cover/.test(r)) return 'Rejected: this Grid Token was issued for a different operation.'
  if (o.issue && !o.issue.issued) return `Held: the Grid Authority refused a token. ${o.issue.reason}`
  if (/Awaiting Grid Token/.test(r)) return 'Held: no Grid Token is attached, so a vendor signature alone is not enough.'
  if (/reviewer|Independent/i.test(r) || o.gw.checks[6]?.status === 'fail') return 'Held: a change this large needs the Independent Reviewer co-signature.'
  return r
}
