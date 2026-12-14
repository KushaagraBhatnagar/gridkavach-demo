# GridKavach

**Secure Every Command. Verify Every Outcome.**

Interactive Round 1 prototype for HackZ'26 (Critical Infrastructure, Energy & Grid Security).

GridKavach is a security layer for rooftop-solar inverter fleets, built on the **Trisakshi Framework**. Three independent witnesses must agree:

| Witness | Question | In this demo |
|---|---|---|
| Command | Who authorised it? | Ed25519 signatures from two separate authorities |
| Grid | Is the total impact within limits? | Evidence-Based Safety Budget per feeder |
| Meter | What actually happened? | Utility DT/feeder evidence reconciled with device claims |

## Evidence-Based Safety Budget

```
Available = L − A − w·U
```

- `L` is the safe change limit of the node.
- `A` is the impact proven by grid evidence.
- `U` is the impact that is authorised but not yet proven.
- `w` is 1.5.

Vendor and firmware groups without a proven record are charged at worst case. When meters contradict what devices report, A is charged at the observed impact and the group is frozen.

## What is in the demo

- **Evidence Budget**: a deceptive firmware attack, a static cap compared with GridKavach, minute by minute.
- **Scenarios** across three pillars:
  - Verify: stolen key, replay and expiry
  - Contain: double-spend, trip-setting drift
  - Reconcile: load rise, late meter data
- **Command Console**: compose real signed commands and launch attacks (forge, tamper, replay, expired, mismatch).
- **Audit Ledger**: a SHA-256 hash-chained log; simulate an insider edit and watch the chain break.
- **How it works**: the model, deployment modes, residual risk and privacy.

Cryptography is real and runs in the browser (tweetnacl Ed25519, Web Crypto SHA-256). Grid physics and meter data are simulated.

## Run locally

```bash
npm install
npm run dev
```

Stack: Vite, React, TypeScript, Tailwind CSS v4, lucide-react.
