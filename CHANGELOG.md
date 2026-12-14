# Changelog

## 2.1 · Review fixes

- Mobile: feeder map stacks vertically below 768 px; formula text scales; hidden tooltips no longer widen the page. No horizontal overflow at 360 px on any section. **Why:** device cards and a tooltip pushed the page to 394 px.
- Overview headline is now "A valid command can still be dangerous." with a shorter supporting line. **Why:** sharper first impression.
- 66.7% is now the largest element of the impact preview, labelled "Lower simulated grid impact", with 2.88 MW vs 0.96 MW comparison bars. The disclaimer stays. Colours stay within the two-colour system (no teal).
- Incident report: "Download PDF report" opens a print-ready report (Save as PDF), alongside the JSON download. **Why:** non-technical judges.
- How It Works: the claim now reads "GridKavach limits authorized operational impact and uses independent meter evidence to identify execution discrepancies." **Why:** avoid implying a guarantee on physical impact.

## 2.0 · Redesign (December 2026)

Two-colour system kept: ink navy `#0F2A3D` for allowed/verified, amber `#E8A33D` for held/rejected/discrepant, dashed outline for pending. Every status pill also carries an icon and screen-reader text, so colour is never the only signal.

### Interactive Demo
- Rebuilt as a 7-step story driven by the real engine (`budgetLab.ts` now calls `GridAuthority.issue` and `reconcile`). **Why:** every number on screen must come from the simulation, not a hand-written table.
- Control bar with Start, Pause, Previous, Next, Restart, speed 0.5×/1×/2× and "Step X of 7". **Why:** judges need to move at their own pace and repeat a step.
- Identical comparison cards for the static cap and GridKavach; rows a static cap cannot fill say "Not available in this approach". **Why:** a fair side-by-side comparison shows what is missing, not an empty space.
- Feeder mini-map with text labels (Curtailed, Held, Frozen). **Why:** makes "which homes are affected" visible without reading numbers.
- Mathematics panel: live formula, four separate quantities (physical impact, worst-case basis, weighted reservation, remaining capacity), tooltips and "Explain in simple words". **Why:** reviewers mixed up worst case and weighted reservation.
- Chart with axis titles, dashed limit line, distinct markers per series, evidence marker, shaded hidden gap with a callout, hover tooltips, a data table and "What does this graph show?". **Why:** the old chart could not be read without explanation.
- Completion summary with 66.7% (computed), disclaimer and next actions.

### Guided demo
- 9-step tour with spotlight, Previous/Next/Pause/Skip/Restart/Exit, arrow keys and Esc. It drives the real demo and asks the ledger to verify. **Why:** a judge can see the whole story in about 90 seconds.

### Overview
- New hero, command-flow strip, expandable pillar cards and an engine-computed impact preview with the "Illustrative simulation result" label.

### Command Console
- Numbered flow, impact preview before sending (expected, charge basis, weighted reservation, feeder/DISCOM admit), human-readable verdict first, animated packet path that stops at the exact rejecting step, technical details behind an expander with copy buttons. **Why:** verdict first for non-experts, detail on demand for experts.
- Role statement: "Roles are simulated in one browser; production requires separate organizations, keys and HSMs."

### Audit Ledger
- Search, filters by decision, section and actor, expandable hashes with copy, source column, plain-English break message. **Why:** the ledger is the evidence trail and must be searchable.

### Security Scenarios
- New "Earning trust" scenario: unproven group reserves 1.44 MW, a Consistent meter result proves it, the same request then reserves 0.72 MW.
- Each scenario shows the control demonstrated and the expected response, a progress bar and a summary with a link to its ledger entries. Progress is kept when switching scenarios.

### How It Works
- Interactive Trisakshi diagram, clickable 8-stage loop, modes table with depends-on and out-of-scope, privacy panel, prototype status (Implemented / Simulated / Proposed) and glossary.

### Accessibility
- 44 px touch targets, 15–16 px body text, visible focus ring, skip link, reduced-motion support, ARIA on charts, tablists and live regions.

### Tests
- `npm test` runs 11 vitest checks: the worked example (L 2.00, expected 0.192, worst case 0.96, w·U 1.44, available 0.56, static 2.88, GridKavach 0.96, 66.7%, A 0.96 and available 1.04 after evidence, group frozen), chart series, all console verdicts, earning trust, DISCOM hold and ledger tamper detection.
