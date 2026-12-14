import { Gauge, KeyRound, Scale } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card, Label } from '../components/ui'

const RULES = [
  ['Admit', 'An operation is admitted only if Available ≥ w·ΔP at both the feeder and the DISCOM node. The reservation is written when the token is issued.'],
  ['Prove', 'If DT or feeder evidence matches the expected change within the minimum detectable change, the impact moves from U to A at the observed value.'],
  ['Contradict', 'If meters contradict the devices, A is charged at the observed impact in the observed direction and the vendor + firmware group is frozen.'],
  ['Freeze', 'A frozen group needs the Independent Reviewer key for every further command; the emergency path stays open. Unfreezing needs a quorum review plus a Consistent test operation.'],
  ['Wait', 'A site meter that only fails to contradict leaves the operation in U. Missing data is Pending, never success.'],
  ['Earn trust', 'Unproven groups are charged at worst case, their full available power. Capacity is released only when an operation has ended: a verified restoration, or physics (zero sun).'],
] as const

const MODES = [
  {
    mode: 'Monitor',
    where: 'DISCOM software only',
    prevents: 'Nothing',
    detects: 'Feeder-level deviations and changes with no token, after the fact',
  },
  {
    mode: 'Integrated',
    where: 'Vendor or fleet platform checks the token before dispatch',
    prevents: 'Stolen logins and API keys, insiders without a token, oversized bulk operations. Authorised impact ≤ L per node',
    detects: 'Compromise of the platform itself (detection only)',
  },
  {
    mode: 'Edge',
    where: 'Inverter firmware for new installs (proposed spec); gateway for C&I sites',
    prevents: 'All of the above, plus a compromised vendor cloud and unauthorised firmware',
    detects: 'Firmware that lies about execution: caught in one evidence interval and frozen',
  },
]

export function ModelView() {
  return (
    <div className="space-y-8">
      <div>
        <Label>Trisakshi Framework</Label>
        <h2 className="mt-1 text-xl font-semibold">Three independent witnesses must agree before a command counts as safe.</h2>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Pillar
          icon={<KeyRound size={18} />}
          name="Verify"
          witness="Command witness"
          q="Who authorised it?"
          body="Two separate authorities sign the same exact operation. A stolen vendor key alone cannot move a single inverter."
        />
        <Pillar
          icon={<Gauge size={18} />}
          name="Contain"
          witness="Grid witness"
          q="Is the total impact within limits?"
          body="A shared feeder budget in MW, with separate headroom for export decrease and increase. Capacity cannot be spent twice."
        />
        <Pillar
          icon={<Scale size={18} />}
          name="Reconcile"
          witness="Meter witness"
          q="What actually happened?"
          body="Utility DT and feeder meters, outside the inverter vendor's chain, confirm or contradict what devices report."
        />
      </div>

      <Card title="Evidence-Based Safety Budget">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,360px)_1fr]">
          <div>
            <div className="whitespace-nowrap rounded-sm bg-ink px-4 py-6 text-center font-mono text-xl text-white">
              Available = L − A − w·U
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <Def k="L" v="Safe change limit of the node, in MW" />
              <Def k="A" v="Impact proven by grid evidence" />
              <Def k="U" v="Impact authorised but not yet proven" />
              <Def k="w" v="Penalty on unproven impact (1.5)" />
            </dl>
            <p className="mt-4 text-sm text-ink/70">
              Static caps bound what the operator believes it authorised. This budget bounds what the grid actually shows.
            </p>
          </div>
          <ol className="space-y-3">
            {RULES.map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-ink/25 font-mono text-xs">
                  {i + 1}
                </span>
                <div>
                  <div className="text-sm font-semibold">{t}</div>
                  <div className="text-sm text-ink/70">{d}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Card>

      <Card title="What each deployment mode prevents and detects" pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="border-b border-ink/10 text-[11px] uppercase tracking-[0.08em] text-ink/55">
              <tr>
                <th className="px-4 py-2 font-medium">Mode</th>
                <th className="px-4 py-2 font-medium">Where the token is checked</th>
                <th className="px-4 py-2 font-medium">Prevents</th>
                <th className="px-4 py-2 font-medium">Detects</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/8 align-top">
              {MODES.map((m) => (
                <tr key={m.mode}>
                  <td className="px-4 py-3 font-semibold">{m.mode}</td>
                  <td className="px-4 py-3 text-ink/75">{m.where}</td>
                  <td className="px-4 py-3 text-ink/75">{m.prevents}</td>
                  <td className="px-4 py-3 text-ink/75">{m.detects}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Residual risk, stated plainly">
          <ul className="list-disc space-y-2 pl-5 text-sm text-ink/75">
            <li>
              If the command source and the Grid Authority are both compromised, each Edge device can still move by up to 20% of
              its rating per hour without the Independent Reviewer's second key.
            </li>
            <li>Monitor mode and a bypassed Integrated platform detect after the fact; they do not prevent.</li>
            <li>Real-time containment needs feeder SCADA. Elsewhere, detection and freeze happen next day from smart-meter data.</li>
            <li>Out of scope: rogue radios, malicious OEM-signed firmware, batteries.</li>
          </ul>
        </Card>
        <Card title="Privacy by design">
          <ul className="list-disc space-y-2 pl-5 text-sm text-ink/75">
            <li>No names, Aadhaar or phone numbers. Meter identities are pseudonymous.</li>
            <li>Deciding evidence is aggregate and utility-owned: DT and feeder meters.</li>
            <li>Household-level data stays access-controlled; dashboards show groups of at least 10 sites.</li>
            <li>Protection functions on the inverter are local and never gated.</li>
          </ul>
        </Card>
      </div>

      <div>
        <Label>About this prototype</Label>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">
          A browser-only simulation of one 11 kV feeder for the HackZ&apos;26 ideathon. Ed25519 signatures (tweetnacl) and SHA-256
          hash chaining (Web Crypto) are real and computed in your browser. Feeder physics, meter data and all figures are
          illustrative, not measured.
        </p>
      </div>
    </div>
  )
}

function Pillar({ icon, name, witness, q, body }: { icon: ReactNode; name: string; witness: string; q: string; body: string }) {
  return (
    <div className="rounded-md border border-ink/12 p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-ink text-white">{icon}</span>
        <span className="text-base font-semibold">{name}</span>
        <span className="ml-auto font-mono text-[11px] uppercase tracking-wider text-ink/55">{witness}</span>
      </div>
      <div className="mt-3 text-sm font-medium">{q}</div>
      <p className="mt-1 text-sm text-ink/70">{body}</p>
    </div>
  )
}

function Def({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-6 font-mono font-semibold">{k}</dt>
      <dd className="text-ink/75">{v}</dd>
    </div>
  )
}
