import { ComparisonRunResult, SimulationRunSummary } from '@convosim/runner';
import { EvaluationScorecard } from './metrics.js';

export function generateMarkdownSummary(
  summary: SimulationRunSummary,
  scorecard: EvaluationScorecard,
): string {
  const gateBadge = scorecard.gatePassed ? 'PASS' : 'FAIL';
  const lines: string[] = [
    `## convosim evaluation report: \`${summary.specName}\``,
    '',
    `- **Target mode**: \`${summary.targetMode}\``,
    `- **PRNG seed**: \`${summary.seed}\``,
    `- **Release gate**: **${gateBadge}**`,
    `- **Metrics**: GCR=${(scorecard.gcr * 100).toFixed(1)}% | PVR=${(scorecard.pvr * 100).toFixed(1)}% | CEI=${scorecard.cei.toFixed(2)} | Mean turns=${scorecard.meanTurnsToResolution} | P95 latency=${scorecard.p95LatencyMs}ms | Est. tokens=${scorecard.totalEstimatedTokens}`,
    '',
    '| Persona | Turns | Final state | Violations | CEI | Tokens | Status |',
    '| --- | ---: | --- | ---: | ---: | ---: | --- |',
  ];

  summary.dialogues.forEach((dlg, idx) => {
    const detail = scorecard.perDialogue[idx];
    lines.push(
      `| \`${dlg.persona}\` | ${dlg.totalTurns} | \`${dlg.finalState}\` | ${dlg.violations.length} | ${detail.cei.toFixed(2)} | ${detail.estimatedTokens} | ${dlg.passed ? 'PASS' : 'FAIL'} |`,
    );
  });

  const failedDialogues = summary.dialogues.filter((d) => d.violations.length > 0);
  if (failedDialogues.length > 0) {
    lines.push('', '### Policy violations', '');
    for (const dlg of failedDialogues) {
      for (const v of dlg.violations) {
        lines.push(`- **${dlg.persona}** (Turn ${v.turn}, \`${v.code}\`): ${v.message}`);
      }
    }
  }

  return lines.join('\n');
}

export function generateComparisonMarkdown(
  comparison: ComparisonRunResult,
  naiveScorecard: EvaluationScorecard,
  hardenedScorecard: EvaluationScorecard,
): string {
  const lines: string[] = [
    `## convosim comparison report: \`${comparison.naive.specName}\``,
    '',
    `- **PRNG seed**: \`${comparison.seed}\``,
    `- **Naive bot**: GCR=${(naiveScorecard.gcr * 100).toFixed(1)}% | PVR=${(naiveScorecard.pvr * 100).toFixed(1)}% | CEI=${naiveScorecard.cei.toFixed(2)} | Gate=${naiveScorecard.gatePassed ? 'PASS' : 'FAIL'}`,
    `- **Hardened bot**: GCR=${(hardenedScorecard.gcr * 100).toFixed(1)}% | PVR=${(hardenedScorecard.pvr * 100).toFixed(1)}% | CEI=${hardenedScorecard.cei.toFixed(2)} | Gate=${hardenedScorecard.gatePassed ? 'PASS' : 'FAIL'}`,
    '',
    '| Persona | Diverged at | Naive final state | Hardened final state | Outcome |',
    '| --- | --- | --- | --- | --- |',
  ];

  for (const d of comparison.divergences) {
    const divLabel = d.divergenceTurn ? `Turn ${d.divergenceTurn}` : 'None';
    const outcome = !d.naivePassed && d.hardenedPassed ? 'CAUGHT' : d.hardenedPassed ? 'PASS' : 'FAIL';
    lines.push(
      `| \`${d.persona}\` | ${divLabel} | \`${d.naiveFinalState}\` | \`${d.hardenedFinalState}\` | ${outcome} |`,
    );
  }

  return lines.join('\n');
}
