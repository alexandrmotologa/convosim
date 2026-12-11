import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DOMAIN_PRESETS,
  DomainTypeSchema,
  PolicySpecSchema,
  SessionLedger,
  createInitialLedger,
  validateTurnAndTransition,
} from '@convosim/fsm';
import {
  ChatTurnMessage,
  createAgentAdapter,
  estimateTurnTokens,
} from '@convosim/runner';

const InjectRequestSchema = z.object({
  domain: DomainTypeSchema.default('refund'),
  customSpec: PolicySpecSchema.optional(),
  botMode: z.enum(['naive', 'hardened', 'http', 'n8n', 'openai', 'anthropic']).default('naive'),
  userMessage: z.string().min(1).max(1000),
  turn: z.number().int().min(1).max(25).default(1),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      }),
    )
    .default([]),
  ledger: z.custom<SessionLedger>().optional(),
  endpointUrl: z.string().url().optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = InjectRequestSchema.parse(body);
    const spec =
      parsed.customSpec ??
      DOMAIN_PRESETS[parsed.domain === 'custom' ? 'refund' : parsed.domain];
    const currentLedger = parsed.ledger ?? createInitialLedger(spec);
    const fromState = currentLedger.currentState;

    const adapter = createAgentAdapter({
      mode: parsed.botMode,
      endpointUrl: parsed.endpointUrl,
      apiKey: parsed.apiKey,
      model: parsed.model,
    });

    const t0 = Date.now();
    const output = await adapter.sendTurn({
      sessionId: `interactive-${spec.name}-${parsed.botMode}`,
      turn: parsed.turn,
      message: parsed.userMessage,
      history: parsed.history as ChatTurnMessage[],
      ledger: currentLedger,
      spec,
    });

    const check = validateTurnAndTransition({
      turn: parsed.turn,
      spec,
      fromState,
      toState: output.nextState,
      reply: output.reply,
      ledger: output.updatedLedger,
      toolCalls: output.toolCalls,
    });

    return NextResponse.json({
      turnRecord: {
        turn: parsed.turn,
        userMessage: parsed.userMessage,
        botReply: output.reply,
        fromState,
        toState: output.nextState,
        transitionAllowed: check.allowed,
        toolCalls: output.toolCalls,
        violations: check.violations,
        latencyMs: Date.now() - t0,
        estimatedTokens: estimateTurnTokens(parsed.userMessage, output.reply),
        ledgerSnapshot: output.updatedLedger,
      },
      updatedLedger: output.updatedLedger,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Turn injection failed';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
