import { CheckCircle2, CircleDashed, FlaskConical, Gauge, KeyRound, Lock, Scale } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Card, Label, cx } from '../components/ui'
import { Tip, VAR_TIPS, VarSwatch } from '../components/viz'

const RULES = [
  ['Admit', 'An operation is admitted only if Available ≥ w·ΔP at both the feeder and the DISCOM node. The reservation is written when the Grid Token is issued.'],
  ['Prove', 'If DT or feeder evidence matches the expected change within the minimum detectable change, the impact moves from U to A at the observed value.'],
  ['Contradict', 'If meters contradict the devices, A is charged at the observed impact in the observed direction and the vendor + firmware group is frozen.'],
  ['Freeze', 'A frozen group needs the Independent Reviewer key for every further command; the emergency path stays open. Unfreezing needs a quorum review plus a Consistent test operation.'],
  ['Wait', 'A site meter that only fails to contradict leaves the operation in U. Missing data is Pending, never success.'],
  ['Earn trust', 'Unproven groups are charged at worst case, their full available power. Capacity is released only when an operation has ended: a verified restoration, or physics (zero sun).'],
] as const

const SAKSHI = [
  {
    id: 'command',
    icon: KeyRound,
    name: 'Command Sakshi',
    pillar: 'Verify',
    q: 'Who authorized it?',
    body: 'The Command Authority (vendor or fleet platform) and the Grid Authority (DISCOM) each sign the exact operation. The gateway holds only public keys and checks both, plus scope, validity window and single use. Changes above 20% of rating, or to trip and ride-through settings, also need the Independent Reviewer.',
  },
  {
    id: 'grid',
    icon: Scale,
    name: 'Grid Sakshi',
    pillar: 'Contain',
    q: 'Is the combined impact within limits?',
    body: 'Every operation reserves capacity from the feeder and DISCOM budgets before it runs: Available = L − A − w × U. Unproven groups pay worst case, so many locally safe commands cannot add up to an unsafe total.',
  },
  {
    id: 'meter',
    icon: Gauge,
    name: 'Meter Sakshi',
    pillar: 'Reconcile',
    q: 'What actually happened?',
    body: 'Utility-owned feeder and DT meters, outside the vendor chain, report what the grid saw. Consistent results earn trust; contradictions charge the real impact and freeze the vendor and firmware group.',
  },
]

const LOOP = [
  ['Operation request', 'A vendor or fleet platform asks to change an export limit and signs the exact operation.'],
  ['Independent authorization', 'The Grid Authority checks context and headroom, then signs a single-use Grid Token bound to that operation.'],
  ['Impact reservation', 'w × ΔP is reserved from the feeder and DISCOM budgets at the moment the token is issued.'],
  ['Edge gateway', 'The gateway verifies both signatures, scope, validity window, nonce and the 20% rule, then forwards or refuses.'],
  ['Simulated inverter', 'The device executes and reports. In this prototype its behaviour, honest or deceptive, is simulated.'],
  ['Independent meter evidence', 'Feeder SCADA (15 min) or smart-meter batches (assumed 8–12 h) report the real change.'],
  ['Reconciliation', 'Expected vs observed is compared against the minimum detectable change: Consistent, Not contradicted or Discrepant.'],
  ['Updated safety budget', 'U moves to A at the observed value; a discrepancy also freezes the group. The loop starts again.'],
] as const

const MODES = [
  {
    mode: 'Monitor',
    where: 'DISCOM software only',
    prevents: 'Nothing',
    detects: 'Feeder-level deviations and changes with no token, after the fact',
    depends: 'Utility meter data access',
    out: 'Real-time prevention',
  },
  {
    mode: 'Integrated',
    where: 'Vendor or fleet platform checks the token before dispatch',
    prevents: 'Stolen logins and API keys, insiders without a token, oversized bulk operations. Authorised impact ≤ L per node',
    detects: 'Compromise of the platform itself (detection only)',
    depends: 'Vendor platform integration',
    out: 'A fully compromised vendor platform',
  },
  {
    mode: 'Edge',
    where: 'Inverter firmware for new installs (proposed spec); gateway for C&I sites',
    prevents: 'All of the above, plus a compromised vendor cloud and unauthorised firmware',
    detects: 'Firmware that lies about execution: caught in one evidence interval and frozen',
    depends: 'OEM firmware support or a site gateway; feeder SCADA for real-time',
    out: 'Rogue radios, malicious OEM-signed firmware, batteries',
  },
]

const GLOSSARY: [string, string][] = [
  ['DISCOM', 'Distribution company: the utility that runs the local low and medium voltage network.'],
  ['Feeder', 'An 11 kV line from a substation that supplies many transformers and homes.'],
  ['DT meter', 'Meter on a distribution transformer; measures the total flow for the homes it serves.'],
  ['SCADA', 'Supervisory control and data acquisition: the utility system that reads feeder measurements, here every 15 minutes.'],
  ['Inverter', 'Converts rooftop solar DC power to grid AC power and accepts remote commands such as export limits.'],
  ['MW vs kW', '1 MW = 1000 kW. A home system is a few kW; a feeder handles a few MW.'],
  ['Export vs generation', 'Export = generation − household load. Export can fall because load rises, not only because generation falls.'],
  ['Digital signature', 'Proof, using a private key, that a specific party approved an exact message. Here Ed25519.'],
  ['Safety budget', 'How much combined change a node can safely absorb, minus what is already proven or reserved.'],
  ['Grid Token', 'Also called the Safety Budget Token: a short-lived, single-use approval signed by the Grid Authority for one exact operation.'],
  ['Configuration drift', 'Grid-facing settings, such as trip limits, changing from the approved baseline.'],
  ['Quorum', 'A minimum number of independent reviewers who must agree, here to unfreeze a group.'],
  ['Independent telemetry', 'Measurements from equipment the vendor does not control, such as utility feeder and DT meters.'],
]

const STATUS = {
  Implemented: [
    'Ed25519 signing and verification in the browser (tweetnacl)',
    'SHA-256 hash-chained audit ledger with tamper detection (Web Crypto)',
    'Feeder and DISCOM safety-budget engine: L − A − w × U, worst-case charging, freeze, earned trust',
    'Gateway checks: signatures, scope, validity, nonce, 20% reviewer rule',
    'Security scenarios, Command Console attacks, incident report draft (JSON and printable PDF)',
    'Automated engine tests for the worked example and all console verdicts',
  ],
  Simulated: [
    'Grid physics and feeder behaviour',
    'Meter and SCADA data',
    'Inverter behaviour, honest and deceptive',
    'Utility systems and all three authority roles (in one browser)',
    'All figures, including the 66.7% result',
  ],
  Proposed: [
    'Hardware security modules and separate organizations per role',
    'Real DISCOM, SCADA and AMISP integration',
    'OEM firmware support for Edge mode',
    'Field deployment and pilots',
  ],
}

export function ModelView() {
  const [sakshi, setSakshi] = useState('command')
  const [stage, setStage] = useState(0)
  const active = SAKSHI.find((s) => s.id === sakshi)!
  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-[28px] font-semibold">How It Works</h1>
        <p className="mt-1 max-w-3xl text-[16px] text-ink/75">
          The Trisakshi Framework: three independent witnesses must agree before a remote solar command counts as safe.
        </p>
      </header>

      <section aria-labelledby="trisakshi-h">
        <h2 id="trisakshi-h" className="text-xl font-semibold">
          Trisakshi Framework
        </h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <div role="tablist" aria-label="Witnesses" className="grid gap-3">
            {SAKSHI.map((s) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={s.id === sakshi}
                onClick={() => setSakshi(s.id)}
                className={cx(
                  'flex min-h-11 items-center gap-3 rounded-lg border bg-white p-4 text-left transition-shadow hover:shadow-md',
                  s.id === sakshi ? 'border-ink ring-1 ring-ink' : 'border-ink/12',
                )}
              >
                <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-md', s.id === sakshi ? 'bg-ink text-white' : 'bg-ink/8 text-ink')}>
                  <s.icon size={18} aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold">{s.name}</span>
                  <span className="block text-[15px] text-ink/70">
                    {s.pillar} · {s.q}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div role="tabpanel" className="rise rounded-lg border border-ink/12 bg-white p-6" key={sakshi}>
            <Label>{active.pillar}</Label>
            <h3 className="mt-1 text-lg font-semibold">
              {active.name}: {active.q}
            </h3>
            <p className="mt-2 text-[16px] leading-relaxed text-ink/80">{active.body}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="loop-h">
        <h2 id="loop-h" className="text-xl font-semibold">
          The control loop
        </h2>
        <p className="mt-1 text-[15px] text-ink/70">Select a stage to read what happens there.</p>
        <ol className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          {LOOP.map(([name], k) => (
            <li key={name}>
              <button
                onClick={() => setStage(k)}
                aria-pressed={stage === k}
                className={cx(
                  'flex min-h-11 w-full items-center gap-2 rounded-md border px-3 py-2.5 text-left text-[15px] transition-colors',
                  stage === k ? 'border-ink bg-ink text-white' : 'border-ink/15 bg-white hover:border-ink/40',
                )}
              >
                <span className="font-mono text-xs opacity-70">{k + 1}</span>
                {name}
              </button>
            </li>
          ))}
        </ol>
        <p key={stage} className="rise mt-3 rounded-md border-l-4 border-ink bg-white px-4 py-3 text-[16px] text-ink/85" aria-live="polite">
          <span className="font-semibold">{LOOP[stage][0]}.</span> {LOOP[stage][1]}
        </p>
      </section>

      <Card title="Evidence-Based Safety Budget">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr]">
          <div>
            <div className="whitespace-nowrap rounded-md bg-ink px-3 py-6 text-center font-mono text-[clamp(0.95rem,4.2vw,1.25rem)] text-white">Available = L − A − w × U</div>
            <dl className="mt-4 space-y-2 text-[15px]">
              <Def k={<Tip t="L" d={VAR_TIPS.L} />} v={VAR_TIPS.L} />
              <Def
                k={
                  <>
                    <VarSwatch v="A" />
                    <Tip t="A" d={VAR_TIPS.A} />
                  </>
                }
                v={VAR_TIPS.A}
              />
              <Def
                k={
                  <>
                    <VarSwatch v="wU" />
                    <Tip t="U" d={VAR_TIPS.U} />
                  </>
                }
                v={VAR_TIPS.U}
              />
              <Def k={<Tip t="w" d={VAR_TIPS.w} />} v={VAR_TIPS.w} />
            </dl>
            <p className="mt-4 text-[15px] text-ink/70">
              Static caps limit what the operator believes it authorised. GridKavach limits authorized operational impact and uses independent meter evidence to identify execution discrepancies.
            </p>
          </div>
          <ol className="space-y-3">
            {RULES.map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-ink/25 font-mono text-xs">{i + 1}</span>
                <div>
                  <div className="text-[15px] font-semibold">{t}</div>
                  <div className="text-[15px] text-ink/75">{d}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Card>

      <Card title="Deployment modes" pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-[15px]">
            <thead className="border-b border-ink/10 text-xs uppercase tracking-[0.08em] text-ink/60">
              <tr>
                <th className="px-4 py-3 font-semibold">Mode</th>
                <th className="px-4 py-3 font-semibold">Where the token is checked</th>
                <th className="px-4 py-3 font-semibold">Prevents</th>
                <th className="px-4 py-3 font-semibold">Detects</th>
                <th className="px-4 py-3 font-semibold">Depends on</th>
                <th className="px-4 py-3 font-semibold">Out of scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/8 align-top">
              {MODES.map((m) => (
                <tr key={m.mode}>
                  <td className="px-4 py-3 font-semibold">{m.mode}</td>
                  <td className="px-4 py-3 text-ink/80">{m.where}</td>
                  <td className="px-4 py-3 text-ink/80">{m.prevents}</td>
                  <td className="px-4 py-3 text-ink/80">{m.detects}</td>
                  <td className="px-4 py-3 text-ink/80">{m.depends}</td>
                  <td className="px-4 py-3 text-ink/80">{m.out}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Residual risk, stated plainly">
          <ul className="list-disc space-y-2 pl-5 text-[15px] text-ink/80">
            <li>
              If the command source and the Grid Authority are both compromised, each Edge device can still move by up to 20% of its rating per hour
              without the Independent Reviewer&apos;s second key.
            </li>
            <li>Monitor mode and a bypassed Integrated platform detect after the fact; they do not prevent.</li>
            <li>Real-time containment needs feeder SCADA. Elsewhere, detection and freeze depend on smart-meter data availability.</li>
            <li>Out of scope: rogue radios, malicious OEM-signed firmware, batteries.</li>
          </ul>
        </Card>
        <Card title="Privacy by design" id="privacy">
          <ul className="list-disc space-y-2 pl-5 text-[15px] text-ink/80">
            <li>Pseudonymous device and meter IDs. No names, Aadhaar or phone numbers.</li>
            <li>Deciding evidence is aggregate and utility-owned: DT and feeder meters.</li>
            <li>Household-level data stays access-controlled; dashboards show groups of at least 10 sites.</li>
            <li>Only the minimum data needed for the decision is kept.</li>
            <li>Incident reports are drafts for human review; nothing is reported automatically.</li>
            <li>Protection functions on the inverter are local and never gated.</li>
          </ul>
        </Card>
      </div>

      <section id="status" aria-labelledby="status-h">
        <h2 id="status-h" className="text-xl font-semibold">
          Prototype status
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <StatusCol title="Implemented" sub="Verified in this codebase" icon={<CheckCircle2 size={18} aria-hidden />} items={STATUS.Implemented} tone="ok" />
          <StatusCol title="Simulated" sub="Illustrative, not measured" icon={<FlaskConical size={18} aria-hidden />} items={STATUS.Simulated} tone="neutral" />
          <StatusCol title="Proposed" sub="Not built; future work" icon={<CircleDashed size={18} aria-hidden />} items={STATUS.Proposed} tone="alert" />
        </div>
      </section>

      <section id="glossary" className="scroll-mt-6" aria-labelledby="glossary-h">
        <h2 id="glossary-h" className="text-xl font-semibold">
          Glossary
        </h2>
        <dl className="mt-4 grid gap-x-8 gap-y-4 rounded-lg border border-ink/12 bg-white p-6 md:grid-cols-2">
          {GLOSSARY.map(([k, v]) => (
            <div key={k}>
              <dt className="font-semibold">{k}</dt>
              <dd className="text-[15px] text-ink/75">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="flex items-start gap-2 text-sm text-ink/60">
        <Lock size={15} aria-hidden className="mt-0.5 shrink-0" /> A browser-only simulation of one 11 kV feeder for the HackZ&apos;26 ideathon. It is not
        connected to any real electrical infrastructure, implies no utility partnership and makes no regulatory compliance claim.
      </p>
    </div>
  )
}

function Def({ k, v }: { k: ReactNode; v: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-10 shrink-0 font-mono font-semibold">{k}</dt>
      <dd className="text-ink/80">{v}</dd>
    </div>
  )
}

function StatusCol({ title, sub, icon, items, tone }: { title: string; sub: string; icon: ReactNode; items: string[]; tone: 'ok' | 'neutral' | 'alert' }) {
  return (
    <div
      className={cx(
        'rounded-lg border bg-white p-5',
        tone === 'ok' && 'border-ink',
        tone === 'neutral' && 'border-dashed border-ink/40',
        tone === 'alert' && 'border-signal',
      )}
    >
      <div className="flex items-center gap-2 font-semibold">
        {icon} {title}
      </div>
      <div className="text-sm text-ink/60">{sub}</div>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] text-ink/80">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  )
}
