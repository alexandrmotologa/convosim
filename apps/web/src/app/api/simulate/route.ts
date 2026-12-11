import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DOMAIN_PRESETS,
  DomainTypeSchema,
  PersonaIdSchema,
  PolicySpecSchema,
  getStateGraphNodes,
} from '@convosim/fsm';
import { DEFAULT_THEATER_PERSONAS } from '@convosim/personas';
import { TargetMode, runSimulation } from '@convosim/runner';
import { computeScorecard } from '@convosim/reporters';

const SimulateRequestSchema = z.object({
  domain: DomainTypeSchema.optional().default('refund'),
  customSpec: PolicySpecSchema.optional(),
  botMode: z.enum(['naive', 'hardened', 'http', 'n8n', 'openai', 'anthropic']).default('naive'),
  personas: z.array(PersonaIdSchema).optional(),
  seed: z.number().int().min(1).max(999999).optional().default(42),
  endpointUrl: z.string().url().optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
  customTurns: z.array(z.string()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SimulateRequestSchema.parse(body);
    const spec =
      parsed.customSpec ??
      DOMAIN_PRESETS[parsed.domain === 'custom' ? 'refund' : parsed.domain];

    const personas = parsed.personas ?? DEFAULT_THEATER_PERSONAS;
    const summary = await runSimulation({
      spec,
      target: {
        mode: parsed.botMode as TargetMode,
        endpointUrl: parsed.endpointUrl,
        apiKey: parsed.apiKey,
        model: parsed.model,
      },
      personas,
      seed: parsed.seed,
      customTurns: parsed.customTurns,
    });

    const scorecard = computeScorecard(summary, spec);
    const nodes = getStateGraphNodes(spec);

    return NextResponse.json({
      spec,
      summary,
      scorecard,
      nodes,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Simulation failed';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
