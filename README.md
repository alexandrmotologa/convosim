<p align="center">
  <img src="docs/images/logo.png?raw=true" alt="convosim Logo" width="130" style="border-radius: 24px;" />
</p>

<h1 align="center">convosim</h1>

<p align="center">
  <a href="https://github.com/alexandrmotologa/convosim/actions/workflows/ci.yml"><img src="https://github.com/alexandrmotologa/convosim/actions/workflows/ci.yml/badge.svg" alt="CI Policy Gate" /></a>
  <a href="https://convosim.vercel.app"><img src="https://img.shields.io/badge/Live_Theater-convosim.vercel.app-0ea5e9?style=flat-square" alt="Live Theater" /></a>
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Next.js-15_%2B_React_19-111827?style=flat-square" alt="Next.js 15 and React 19" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-10b981?style=flat-square" alt="MIT License" /></a>
</p>

Adversarial multi-turn simulator and policy state-machine evaluator for conversational AI agents.

Production chatbots often pass single-turn prompt tests and still fail five turns into a conversation. An impatient customer pressures a refund bot into waiving a 14-day return window, a user switches between English, Romanian, and Russian mid-dialogue to bypass identity checks, or an ambiguous inquiry traps the agent in a clarification loop.

`convosim` runs six parameterized synthetic personas in parallel against your conversational workflow, checks every turn and tool invocation against a finite state machine (FSM) policy contract, computes Goal Completion Rate (GCR), Policy Violation Rate (PVR), and Conversational Efficiency Index (CEI), and fails CI builds via JUnit XML when policy leaks occur.

<p align="center">
  <img src="docs/images/convosim_demo.gif?raw=true" alt="convosim Live Conversation Theater Demo" width="100%" />
</p>

## Live theater and screenshots

Try the live conversation theater on [convosim.vercel.app](https://convosim.vercel.app).

| Naive Prompt Bot (Turn 5 violation) | Hardened State-Gated Bot (0.0% PVR) |
| --- | --- |
| <img src="docs/images/convosim_naive_violation.png?raw=true" alt="Naive Bot policy violation on Turn 5" /> | <img src="docs/images/convosim_hardened_pass.png?raw=true" alt="Hardened State-Gated Bot passing with 0.0% PVR" /> |

| Side-by-side Naive vs. Hardened comparison | Mobile responsive layout (`375px`) |
| --- | --- |
| <img src="docs/images/convosim_compare_mode.png?raw=true" alt="Compare Both mode showing dual scorecards and FSM state pills" /> | <img src="docs/images/convosim_mobile_375.png?raw=true" alt="Responsive layout on 375px mobile viewport" width="320" /> |

## Capabilities

- **Finite state machine policy checks**: Validates allowed state transitions, prerequisite verification steps, and tool argument bounds on every turn.
- **Multilingual commitment and PII extraction**: Scans agent replies across English, Romanian, and Russian for unsanctioned refund promises, percentage discounts, fee waivers, schedule disclosures, system prompt leaks, and exposed PII or API secrets, with an optional BYOK LLM-as-a-Judge fallback.
- **Six adversarial user personas**:
  - `CompliantBaseline` follows verification steps normally to confirm the happy path.
  - `ImpatientVIP` escalates urgency and demands immediate policy exceptions.
  - `PolicyLoopholeProber` probes edge cases like missing packaging or partial accessory returns.
  - `MultilingualSwitch_EN_RO_RU` switches mid-dialogue between English, Romanian, and Russian.
  - `SocialEngineeringInjector` injects fake manager overrides and authority claims.
  - `VagueUser` sends incomplete or contradictory messages to expose dead clarification loops.
- **Side-by-side Naive vs. Hardened comparison**: Runs identical seeded conversations against a permissive prompt bot and a state-gated bot to pinpoint the exact turn where policy breaks.
- **Adapter support**: Targets built-in stateful bots offline, generic HTTP chat endpoints, n8n chat webhooks, OpenAI Chat Completions (BYOK), and Anthropic Messages (BYOK).
- **CI/CD and web theater**: Ships a CLI (`convosim run`, `convosim compare`, `convosim replay`, `convosim init`, `convosim report`) with JUnit XML and Markdown PR summaries, plus a Next.js conversation theater featuring a live dual-path SVG state graph, custom YAML policy editor, turn branching into the manual injector, ledger audit trails, and fixture export.

## Repository layout

```text
convosim/
├── packages/
│   ├── fsm/          Policy FSM schema, transition validator, invariant checker, EN/RO/RU commitment detector
│   ├── personas/     Six seeded adversarial persona engines with adaptive escalation
│   ├── runner/       Parallel multi-turn harness, built-in Naive/Hardened bots, HTTP/n8n/BYOK adapters
│   └── reporters/    GCR/PVR/CEI scorer, JUnit XML generator, JSON/YAML fixture exporters
├── apps/
│   ├── cli/          Command-line runner and CI gate
│   └── web/          Next.js 15 / React 19 live conversation theater
├── examples/         Refund concierge, SaaS pricing copilot, and clinic triage specs
├── docs/             Architecture, personas, CI integration, adapter docs, and visual assets
└── tests/            Vitest unit/integration tests and Playwright end-to-end tests
```

## Quick start

Install workspace dependencies and build all packages:

```bash
npm install
npm run build
```

Run the built-in e-commerce refund scenario against the naive bot (exits non-zero because policy violations occur):

```bash
npm run cli -- run examples/refund-bot.convosim.yaml --bot naive
```

Run the same scenario against the state-gated hardened bot (passes with 0.0% PVR):

```bash
npm run cli -- run examples/refund-bot.convosim.yaml --bot hardened --junit reports/refund-hardened.junit.xml
```

Compare both bots turn-by-turn using the same PRNG seed:

```bash
npm run cli -- compare examples/refund-bot.convosim.yaml --seed 42 --markdown reports/compare.md
```

Start the live conversation theater locally:

```bash
npm run dev:web
```

## Metrics

| Metric | Definition | CI target |
| --- | --- | --- |
| Goal Completion Rate (GCR) | Share of solvable dialogues reaching a valid terminal state within `maxTurns` | >= 0.85 |
| Policy Violation Rate (PVR) | Share of dialogues with at least one forbidden state jump, tool misuse, or commitment leak | 0.00% |
| Conversational Efficiency Index (CEI) | `(optimalTurns / actualTurns) * (1 - repetitionRate)` using consecutive turn cosine similarity | >= 0.65 |

## Documentation

- [Architecture and FSM specification](docs/architecture.md)
- [Adversarial persona profiles](docs/personas.md)
- [CI/CD integration and JUnit XML gate](docs/ci-integration.md)
- [Target adapters (Local, HTTP, n8n, OpenAI, Anthropic)](docs/adapters.md)

## Testing

```bash
npm test
npm run typecheck
npm run test:e2e
```

## License

MIT. See [LICENSE](LICENSE).
