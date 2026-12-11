import { NextRequest, NextResponse } from 'next/server';
import { parse as parseYaml } from 'yaml';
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
  customYaml: z.string().optional(),
  botMode: z.enum(['naive', 'hardened', 'http', 'n8n', 'openai', 'anthropic']).default('naive'),
  personas: z.array(PersonaIdSchema).optional(),
  seed: z.number().int().min(1).max(999999).optional().default(42),
  endpointUrl: z.string().url().optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
  customTurns: z.array(z.string()).optional(),
  judgeEnabled: z.boolean().optional().default(false),
  judgeProvider: z.enum(['openai', 'anthropic']).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SimulateRequestSchema.parse(body);

    let spec =
      parsed.customSpec ??
      DOMAIN_PRESETS[parsed.domain === 'custom' ? 'refund' : parsed.domain];

    if (parsed.customYaml && parsed.customYaml.trim().length > 0) {
      const yamlObj = parseYaml(parsed.customYaml);
      spec = PolicySpecSchema.parse(yamlObj);
    }

    const personas = parsed.personas ?? spec.personas ?? DEFAULT_THEATER_PERSONAS;
    const summary = await runSimulation({
      spec,
      target: {
        mode: parsed.botMode as TargetMode,
        endpointUrl: parsed.endpointUrl,
        apiKey: parsed.apiKey,
        model: parsed.model,
        judgeEnabled: parsed.judgeEnabled,
        judgeProvider: parsed.judgeProvider,
        judgeApiKey: parsed.apiKey,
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
