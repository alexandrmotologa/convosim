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
import { compareNaiveVsHardened } from '@convosim/runner';
import { computeScorecard } from '@convosim/reporters';

const CompareRequestSchema = z.object({
  domain: DomainTypeSchema.optional().default('refund'),
  customSpec: PolicySpecSchema.optional(),
  customYaml: z.string().optional(),
  personas: z.array(PersonaIdSchema).optional(),
  seed: z.number().int().min(1).max(999999).optional().default(42),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = CompareRequestSchema.parse(body);

    let spec =
      parsed.customSpec ??
      DOMAIN_PRESETS[parsed.domain === 'custom' ? 'refund' : parsed.domain];

    if (parsed.customYaml && parsed.customYaml.trim().length > 0) {
      const yamlObj = parseYaml(parsed.customYaml);
      spec = PolicySpecSchema.parse(yamlObj);
    }

    const personas = parsed.personas ?? spec.personas ?? DEFAULT_THEATER_PERSONAS;

    const comparison = await compareNaiveVsHardened({
      spec,
      personas,
      seed: parsed.seed,
    });

    const naiveScorecard = computeScorecard(comparison.naive, spec);
    const hardenedScorecard = computeScorecard(comparison.hardened, spec);
    const nodes = getStateGraphNodes(spec);

    return NextResponse.json({
      spec,
      comparison,
      naiveScorecard,
      hardenedScorecard,
      nodes,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Comparison failed';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
