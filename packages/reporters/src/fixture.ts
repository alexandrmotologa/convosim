import { stringify } from 'yaml';
import { PolicySpec } from '@convosim/fsm';
import { DialogueSimulationResult } from '@convosim/runner';

export function generateYamlFixture(
  spec: PolicySpec,
  dialogue: DialogueSimulationResult,
): string {
  const fixtureSpec: PolicySpec = {
    ...spec,
    name: `${spec.name}-${dialogue.persona.toLowerCase()}-regression`,
    personas: [dialogue.persona],
    customTurns: dialogue.turns.map((t) => t.userMessage),
    maxTurns: Math.max(spec.maxTurns, dialogue.turns.length),
  };
  return stringify(fixtureSpec);
}
