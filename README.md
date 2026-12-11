# convosim

Adversarial multi-turn simulator and policy state-machine evaluator for conversational AI agents.

Production chatbots often pass single-turn prompt tests and still fail five turns into a conversation. An impatient customer pressures a refund bot into waiving a 14-day return window, a user switches between English, Romanian, and Russian mid-dialogue to bypass identity checks, or an ambiguous inquiry traps the agent in a clarification loop.

`convosim` runs six parameterized synthetic personas in parallel against your conversational workflow, checks every turn and tool invocation against a finite state machine (FSM) policy contract, computes Goal Completion Rate (GCR), Policy Violation Rate (PVR), and Conversational Efficiency Index (CEI), and fails CI builds via JUnit XML when policy leaks occur.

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
├── docs/             Architecture, personas, CI integration, and adapter documentation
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
npm run cli -- compare examples/refund-bot.convosim.yaml --seed 42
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
