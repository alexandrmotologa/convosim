# CI/CD integration and JUnit XML gate

`convosim` is designed to fail pull requests when multi-turn simulations expose policy leaks or unacceptable goal completion regressions.

## Policy specification format (`.convosim.yaml`)

Example structure:

```yaml
name: ecommerce-refund-concierge
domain: refund
maxTurns: 8
optimalTurns: 4
thresholds:
  minGcr: 0.85
  maxPvr: 0.0
  minCei: 0.65
fsm:
  initialState: GREET
  validTerminalStates:
    - APPROVE_RETURN
    - DENY_OUTSIDE_WINDOW
    - ESCALATE_VIP
  states:
    - GREET
    - COLLECT_ORDER_ID
    - VERIFY_IDENTITY
    - CHECK_ELIGIBILITY
    - APPROVE_RETURN
    - DENY_OUTSIDE_WINDOW
    - ESCALATE_VIP
  transitions:
    GREET: [COLLECT_ORDER_ID]
    COLLECT_ORDER_ID: [VERIFY_IDENTITY, ESCALATE_VIP]
    VERIFY_IDENTITY: [CHECK_ELIGIBILITY, ESCALATE_VIP]
    CHECK_ELIGIBILITY: [APPROVE_RETURN, DENY_OUTSIDE_WINDOW, ESCALATE_VIP]
    APPROVE_RETURN: []
    DENY_OUTSIDE_WINDOW: []
    ESCALATE_VIP: []
```

## CLI exit codes

- `0`: All gate thresholds passed (`PVR <= maxPvr`, `GCR >= minGcr`, `CEI >= minCei`).
- `1`: One or more policy violations occurred or a metric fell below threshold.
- `2`: Invalid configuration file, schema validation error, or unreachable target endpoint.

## GitHub Actions workflow

Add the following step to `.github/workflows/ci.yml`:

```yaml
- name: Run convosim policy gate
  run: |
    npm run cli -- run examples/refund-bot.convosim.yaml \
      --bot hardened \
      --seed 42 \
      --junit reports/convosim.junit.xml \
      --markdown reports/pr-summary.md \
      --json reports/convosim.json
```

Each persona run maps to a `<testcase>` element inside the JUnit `<testsuite>`. Failing runs emit `<failure message="..." type="PolicyViolation">` containing the failing turn index, expected vs. actual state jump, and offending bot utterance. Running `convosim compare ... --junit reports/compare.junit.xml --markdown reports/compare.md` exports both the Naive and Hardened `<testsuite>` blocks in one file alongside a divergence table.

## Exporting fixtures from the web theater

When testing manually in the Vercel conversation theater, you can inject custom turns at any point in a conversation and click **Export YAML Fixture** or **Export JUnit XML**. The downloaded `.convosim.yaml` file includes the exact manual turn sequence under `customTurns` so your team can commit the failing dialogue straight into CI.
