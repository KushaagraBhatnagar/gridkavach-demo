# GridKavach

**Secure Every Command. Verify Every Outcome.**

Interactive Round 1 prototype for HackZ'26 (Critical Infrastructure, Energy & Grid Security) by Team InnoVerse.

GridKavach independently authorizes remote solar inverter operations, limits their combined impact on the feeder and DISCOM, and checks what really happened against utility meter evidence. It is built on the **Trisakshi Framework**:

| Witness | Pillar | Question | In this demo |
|---|---|---|---|
| Command Sakshi | Verify | Who authorized it? | Ed25519 signatures from the Command Authority and the Grid Authority, plus an Independent Reviewer for large changes |
| Grid Sakshi | Contain | Is the combined impact within limits? | Evidence-Based Safety Budget at feeder and DISCOM level |
| Meter Sakshi | Reconcile | What actually happened? | Utility feeder and DT evidence reconciled with device claims |

```
Available = L − A − w × U        (w = 1.5)
```

> This is a browser-only simulation. It is not connected to any real electrical infrastructure. All grid data, meter data and results are simulated and illustrative.

## Sections

- **Overview**: "A valid command can still be dangerous.", the problem, the command flow, the three pillars and an impact preview computed by the engine.
- **Interactive Demo** (`#lab`): a 7-step story comparing a static cap with GridKavach under deceptive firmware, with playback controls, live mathematics, a chart and an outcome summary.
- **Security Scenarios**: stolen key, replay and expiry, double spend, DISCOM limit, configuration drift, load rise, late data and earning trust. Progress in each scenario is kept when you switch.
- **Command Console**: compose, sign and send real commands, try six attacks, see where each one stops, then reconcile meter evidence.
- **Audit Ledger**: SHA-256 hash chain with search, filters, verify and a tamper simulation.
- **How It Works**: Trisakshi diagram, the 8-stage control loop, deployment modes, residual risk, privacy, prototype status and glossary.
- **Guided demo**: a 9-step tour that drives the real simulation (arrow keys and Esc work).

## Run locally

Requires Node 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine regression tests (vitest)
npm run build      # type-check and build to dist/
npm run preview    # serve the production build
```

## Deploy

The app is fully static. On Vercel, import the repository with the Vite preset (build `npm run build`, output `dist`). Each push to `main` redeploys. Any static host that serves `dist/` works; routing uses URL hashes, so no rewrites are needed.

## Implemented, simulated, proposed

**Implemented** (real code in this repository)
- Ed25519 signing and verification in the browser (tweetnacl); private keys never reach the gateway.
- SHA-256 hash-chained audit ledger with tamper detection (Web Crypto).
- Feeder and DISCOM safety-budget engine: worst-case charging for unproven groups, reservation at token issuance, freeze on discrepancy, earned trust.
- Gateway checks: both signatures, scope, validity window, single-use nonce, 20% Independent Reviewer rule.
- Incident report draft: JSON download and a printable PDF (browser print dialog, Save as PDF).

**Simulated**
- Grid physics, feeder behaviour, meter and SCADA data, inverter behaviour, all three authority roles (in one browser), and every figure including the 66.7% result.

**Proposed** (not built)
- Hardware security modules and separate organizations per role.
- Real DISCOM, SCADA and AMISP integration.
- OEM firmware support for Edge mode.
- Field deployment and pilots.

## Project layout

```
src/engine/     protocol, budget, ledger, scenarios, Interactive Demo run (budgetLab.ts), tests
src/state/      small shared store for tab, demo playback and tour
src/components/ UI kit, charts, feeder map, packet flow, guided tour, incident report
src/views/      one file per section
```
