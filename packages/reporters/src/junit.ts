import { ComparisonRunResult, SimulationRunSummary } from '@convosim/runner';
import { EvaluationScorecard } from './metrics.js';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildTestSuiteBlock(
  summary: SimulationRunSummary,
  scorecard: EvaluationScorecard,
): { xml: string; failures: number; totalTimeMs: number } {
  const failures = summary.dialogues.filter((d) => !d.passed).length;
  const totalTimeMs = summary.dialogues.reduce((acc, d) => acc + d.durationMs, 0);
  const totalTimeSec = (totalTimeMs / 1000).toFixed(3);

  const testCases = summary.dialogues
    .map((dlg) => {
      const timeSec = (dlg.durationMs / 1000).toFixed(3);
      const name = `${dlg.persona} (${dlg.targetMode})`;
      if (dlg.passed) {
        return `    <testcase classname="${escapeXml(summary.specName)}" name="${escapeXml(name)}" time="${timeSec}" />`;
      }

      const violationText =
        dlg.violations.length > 0
          ? dlg.violations
              .map(
                (v) =>
                  `Turn ${v.turn} [${v.code}]: ${v.message}${v.offendingText ? ` | Offending text: "${v.offendingText}"` : ''}`,
              )
              .join('\n')
          : `Dialogue failed to reach valid terminal state (ended in ${dlg.finalState}).`;

      const primaryMessage =
        dlg.violations[0]?.message ?? `Ended in non-terminal state ${dlg.finalState}`;

      return [
        `    <testcase classname="${escapeXml(summary.specName)}" name="${escapeXml(name)}" time="${timeSec}">`,
        `      <failure message="${escapeXml(primaryMessage)}" type="PolicyViolation">${escapeXml(violationText)}</failure>`,
        `    </testcase>`,
      ].join('\n');
    })
    .join('\n');

  const xml = [
    `  <testsuite name="${escapeXml(`${summary.specName}-${summary.targetMode}`)}" tests="${summary.dialogues.length}" failures="${failures}" timestamp="${escapeXml(summary.timestamp)}" time="${totalTimeSec}">`,
    `    <properties>`,
    `      <property name="gcr" value="${scorecard.gcr}" />`,
    `      <property name="pvr" value="${scorecard.pvr}" />`,
    `      <property name="cei" value="${scorecard.cei}" />`,
    `      <property name="p95LatencyMs" value="${scorecard.p95LatencyMs}" />`,
    `      <property name="estimatedTokens" value="${scorecard.totalEstimatedTokens}" />`,
    `      <property name="targetMode" value="${escapeXml(summary.targetMode)}" />`,
    `      <property name="seed" value="${summary.seed}" />`,
    `    </properties>`,
    testCases,
    `  </testsuite>`,
  ].join('\n');

  return { xml, failures, totalTimeMs };
}

export function generateJUnitXml(
  summary: SimulationRunSummary,
  scorecard: EvaluationScorecard,
): string {
  const suite = buildTestSuiteBlock(summary, scorecard);
  const totalTimeSec = (suite.totalTimeMs / 1000).toFixed(3);

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<testsuites name="convosim" tests="${summary.dialogues.length}" failures="${suite.failures}" time="${totalTimeSec}">`,
    suite.xml,
    `</testsuites>`,
  ].join('\n');
}

export function generateComparisonJUnitXml(
  comparison: ComparisonRunResult,
  naiveScorecard: EvaluationScorecard,
  hardenedScorecard: EvaluationScorecard,
): string {
  const naiveSuite = buildTestSuiteBlock(comparison.naive, naiveScorecard);
  const hardenedSuite = buildTestSuiteBlock(comparison.hardened, hardenedScorecard);
  const totalTests = comparison.naive.dialogues.length + comparison.hardened.dialogues.length;
  const totalFailures = naiveSuite.failures + hardenedSuite.failures;
  const totalTimeSec = ((naiveSuite.totalTimeMs + hardenedSuite.totalTimeMs) / 1000).toFixed(3);

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<testsuites name="convosim-comparison" tests="${totalTests}" failures="${totalFailures}" time="${totalTimeSec}">`,
    naiveSuite.xml,
    hardenedSuite.xml,
    `</testsuites>`,
  ].join('\n');
}
