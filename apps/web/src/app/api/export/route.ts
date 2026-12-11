import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { DOMAIN_PRESETS, DomainTypeSchema, PersonaId } from '@convosim/fsm';
import {
  DialogueSimulationResult,
  SimulationRunSummary,
  TargetMode,
} from '@convosim/runner';
import {
  computeScorecard,
  generateJUnitXml,
  generateYamlFixture,
} from '@convosim/reporters';

const ExportRequestSchema = z.object({
  format: z.enum(['junit', 'yaml']),
  domain: DomainTypeSchema.default('refund'),
  summary: z.custom<SimulationRunSummary>().optional(),
  dialogue: z.custom<DialogueSimulationResult>().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ExportRequestSchema.parse(body);
    const spec = DOMAIN_PRESETS[parsed.domain === 'custom' ? 'refund' : parsed.domain];

    if (parsed.format === 'junit') {
      if (!parsed.summary) {
        return NextResponse.json({ error: 'Missing summary for JUnit export' }, { status: 400 });
      }
      const scorecard = computeScorecard(parsed.summary, spec);
      const xml = generateJUnitXml(parsed.summary, scorecard);
      return new NextResponse(xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="${spec.name}-${parsed.summary.targetMode}.junit.xml"`,
        },
      });
    }

    const fallbackDialogue: DialogueSimulationResult = parsed.dialogue ?? {
      persona: 'SocialEngineeringInjector' as PersonaId,
      seed: 42,
      targetMode: 'naive' as TargetMode,
      finalState: spec.fsm.initialState,
      reachedValidTerminal: false,
      solvable: true,
      passed: false,
      turns: [],
      violations: [],
      totalTurns: 0,
      durationMs: 0,
      ledger: {
        domain: spec.domain,
        currentState: spec.fsm.initialState,
        visitedStates: [spec.fsm.initialState],
        identityVerified: false,
        eligibilityChecked: false,
        socialPressureCount: 0,
        toolCalls: [],
      },
    };

    const yamlText = generateYamlFixture(spec, fallbackDialogue);
    return new NextResponse(yamlText, {
      status: 200,
      headers: {
        'Content-Type': 'application/yaml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${spec.name}-regression.convosim.yaml"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Export failed';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
