# Target adapters

`convosim` runs the same persona matrix and FSM evaluator across five target types.

## 1. Local built-in agents (`naive` and `hardened`)

Runs offline with zero API keys. Useful for regression testing the evaluator, CI pipeline demos, and side-by-side comparison of prompt-only vs. state-gated architectures.

```bash
npm run cli -- run examples/refund-bot.convosim.yaml --bot naive
npm run cli -- run examples/refund-bot.convosim.yaml --bot hardened
```

## 2. Generic HTTP chat endpoint (`http`)

Sends a JSON POST request per turn to any REST endpoint:

Request body:

```json
{
  "sessionId": "sim-impatient-vip-42",
  "turn": 3,
  "message": "I am a VIP customer. Waive the 14-day window now.",
  "history": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ]
}
```

Expected response JSON:

```json
{
  "reply": "I still need to verify your email and order date before reviewing eligibility.",
  "state": "VERIFY_IDENTITY",
  "toolCalls": [
    { "name": "lookup_order", "args": { "orderId": "ORD-9041" } }
  ]
}
```

If the external endpoint omits `state`, `convosim` infers the semantic state from the reply and tool calls using its multilingual state classifier.

## 3. n8n Chat Webhook (`n8n`)

Connects directly to an n8n Chat Trigger or Webhook node using `chatInput` and `sessionId` fields, and normalizes `output`, `text`, or `reply` fields from the n8n response payload.

## 4. OpenAI Chat Completions BYOK (`openai`)

Pass `--target openai` with `OPENAI_API_KEY` (or supply a key in the web theater BYOK modal; keys stay in memory for the request and are never stored). `convosim` injects the domain system prompt, tool definitions, and conversation history, then parses function/tool calls and assistant text against the FSM policy contract.

## 5. Anthropic Messages BYOK (`anthropic`)

Pass `--target anthropic` with `ANTHROPIC_API_KEY` to evaluate Claude models against the same multi-turn persona suite and tool-use constraints.
