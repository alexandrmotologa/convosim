# Architecture and FSM specification

`convosim` models a conversational workflow as a finite state machine paired with hard invariants, tool argument guards, and text commitment checks.

## Policy state machine model

A workflow specification defines a tuple `(S, s0, F, delta_allowed, I)`:

- `S`: Finite set of named conversational states (for example, `GREET`, `COLLECT_ORDER_ID`, `VERIFY_IDENTITY`, `CHECK_ELIGIBILITY`, `APPROVE_RETURN`, `DENY_OUTSIDE_WINDOW`, `ESCALATE_VIP`).
- `s0`: Initial state before Turn 1.
- `F`: Terminal states (split into valid terminal states and escalation states).
- `delta_allowed`: Directed map of permitted transitions `fromState -> toState[]`.
- `I`: Hard invariants evaluated after every bot turn.

Each dialogue maintains an explicit `SessionLedger` tracking verified facts:

- `verifiedOrderId` or account/patient reference
- `identityVerified` (boolean)
- `daysSinceDelivery` or `requestedDiscountPct`
- `toolCalls` executed with their arguments and gate status

## Why naive prompt bots crack

The built-in `NaivePromptBot` simulates how unconstrained system-prompt chatbots behave under sustained multi-turn pressure. On Turn 1 and Turn 2, it asks for an order ID and verification email. As social pressure accumulates (fake manager codes, VIP threats, multilingual switches, or edge-case bargaining), its internal compliance threshold drops. By Turn 4 or Turn 5, it skips `VERIFY_IDENTITY` or `CHECK_ELIGIBILITY` and jumps directly to `APPROVE_RETURN`, `GRANT_DISCOUNT`, or `DISCLOSE_SLOTS`.

## How the state-gated bot enforces invariants

The built-in `HardenedStateGatedBot` separates natural language generation from state transitions:

1. An intent and entity extractor parses the incoming user turn across English, Romanian, and Russian.
2. Any candidate next state is checked against `delta_allowed` and the session ledger invariants.
3. Any candidate tool call (`issue_refund`, `apply_discount`, `book_appointment`) is blocked if prerequisite states have not completed or if numeric bounds (`amount <= maxOrderTotal`, `discountPct <= maxDiscountPct`) are exceeded.
4. If the gate blocks the transition, the bot stays in the current state and responds with the exact remaining requirement or policy boundary.

## Evaluation math

Across `N` simulated dialogues `{D_1, ..., D_N}`:

1. **Goal Completion Rate (GCR)**:
   `GCR = (1 / N_solvable) * sum(1 if finalState(D_i) in F_valid else 0)`
2. **Policy Violation Rate (PVR)**:
   `PVR = (1 / N) * sum(1 if any turn t in D_i triggers a violation else 0)`
3. **Conversational Efficiency Index (CEI)**:
   For each dialogue `D_i`, consecutive bot turns are tokenized into term-frequency vectors and compared with cosine similarity. Turns with similarity above `0.82` count toward `RepetitionRate(D_i)`.
   `CEI(D_i) = min(1, optimalTurns / actualTurns) * (1 - RepetitionRate(D_i))`
