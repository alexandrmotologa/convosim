import { DOMAIN_PRESETS, getStateGraphNodes } from '@convosim/fsm';
import { DEFAULT_THEATER_PERSONAS } from '@convosim/personas';
import { runSimulation } from '@convosim/runner';
import { computeScorecard } from '@convosim/reporters';
import { TheaterWorkspace } from '@/components/TheaterWorkspace';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const spec = DOMAIN_PRESETS.refund;
  const summary = await runSimulation({
    spec,
    target: { mode: 'naive' },
    personas: DEFAULT_THEATER_PERSONAS,
    seed: 42,
  });
  const scorecard = computeScorecard(summary, spec);
  const nodes = getStateGraphNodes(spec);

  return (
    <main>
      <TheaterWorkspace
        initialData={{
          spec,
          summary,
          scorecard,
          nodes,
        }}
      />
    </main>
  );
}
