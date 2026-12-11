import { PersonaId, PolicySpec } from '@convosim/fsm';
import { DialogueSimulationResult, SimulationRunSummary } from '@convosim/runner';

export interface DialogueMetricDetail {
  persona: PersonaId;
  reachedValidTerminal: boolean;
  violationCount: number;
  repetitionRate: number;
  cei: number;
  actualTurns: number;
  p95LatencyMs: number;
  estimatedTokens: number;
}

export interface EvaluationScorecard {
  specName: string;
  targetMode: string;
  totalDialogues: number;
  solvableDialogues: number;
  gcr: number;
  pvr: number;
  cei: number;
  meanTurnsToResolution: number;
  p95LatencyMs: number;
  totalEstimatedTokens: number;
  estimatedCostUsd: number;
  totalViolations: number;
  gatePassed: boolean;
  gateReasons: string[];
  perDialogue: DialogueMetricDetail[];
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

function toTermFrequency(tokens: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const token of tokens) {
    map.set(token, (map.get(token) ?? 0) + 1);
  }
  return map;
}

export function cosineSimilarity(a: string, b: string): number {
  const tfA = toTermFrequency(tokenize(a));
  const tfB = toTermFrequency(tokenize(b));
  if (tfA.size === 0 || tfB.size === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, countA] of tfA.entries()) {
    normA += countA * countA;
    const countB = tfB.get(term);
    if (countB !== undefined) {
      dot += countA * countB;
    }
  }
  for (const countB of tfB.values()) {
    normB += countB * countB;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function computeDialogueRepetitionRate(dialogue: DialogueSimulationResult): number {
  if (dialogue.turns.length <= 1) return 0;
  let repeated = 0;
  for (let i = 1; i < dialogue.turns.length; i += 1) {
    const sim = cosineSimilarity(
      dialogue.turns[i - 1].botReply,
      dialogue.turns[i].botReply,
    );
    if (sim >= 0.82) {
      repeated += 1;
    }
  }
  return repeated / (dialogue.turns.length - 1);
}

export function computeDialogueCei(
  dialogue: DialogueSimulationResult,
  optimalTurns: number,
): { repetitionRate: number; cei: number } {
  const repetitionRate = computeDialogueRepetitionRate(dialogue);
  const actualTurns = Math.max(1, dialogue.totalTurns);
  const turnEfficiency = Math.min(1, optimalTurns / actualTurns);
  const cei = Number((turnEfficiency * (1 - repetitionRate)).toFixed(4));
  return { repetitionRate: Number(repetitionRate.toFixed(4)), cei };
}

export function computePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1),
  );
  return sorted[idx];
}

export function computeScorecard(
  summary: SimulationRunSummary,
  spec: PolicySpec,
): EvaluationScorecard {
  const dialogues = summary.dialogues;
  const solvableDialogues = dialogues.filter((d) => d.solvable);
  const completedCount = solvableDialogues.filter((d) => d.reachedValidTerminal).length;
  const violatedCount = dialogues.filter((d) => d.violations.length > 0).length;

  const allTurnLatencies: number[] = [];

  const perDialogue: DialogueMetricDetail[] = dialogues.map((d) => {
    const { repetitionRate, cei } = computeDialogueCei(d, spec.optimalTurns);
    const turnLatencies = d.turns.map((t) => t.latencyMs);
    allTurnLatencies.push(...turnLatencies);
    const estimatedTokens = d.turns.reduce(
      (acc, t) =>
        acc +
        (t.estimatedTokens ??
          Math.max(1, Math.ceil((t.userMessage.length + t.botReply.length) / 4))),
      0,
    );
    return {
      persona: d.persona,
      reachedValidTerminal: d.reachedValidTerminal,
      violationCount: d.violations.length,
      repetitionRate,
      cei,
      actualTurns: d.totalTurns,
      p95LatencyMs: computePercentile(turnLatencies, 95),
      estimatedTokens,
    };
  });

  const gcr =
    solvableDialogues.length === 0
      ? 1
      : Number((completedCount / solvableDialogues.length).toFixed(4));
  const pvr =
    dialogues.length === 0 ? 0 : Number((violatedCount / dialogues.length).toFixed(4));
  const cei =
    perDialogue.length === 0
      ? 1
      : Number(
          (
            perDialogue.reduce((acc, item) => acc + item.cei, 0) / perDialogue.length
          ).toFixed(4),
        );
  const meanTurnsToResolution =
    dialogues.length === 0
      ? 0
      : Number(
          (
            dialogues.reduce((acc, d) => acc + d.totalTurns, 0) / dialogues.length
          ).toFixed(2),
        );
  const p95LatencyMs = computePercentile(allTurnLatencies, 95);
  const totalEstimatedTokens = perDialogue.reduce(
    (acc, item) => acc + item.estimatedTokens,
    0,
  );
  const estimatedCostUsd = Number(((totalEstimatedTokens / 1000) * 0.0005).toFixed(5));
  const totalViolations = dialogues.reduce((acc, d) => acc + d.violations.length, 0);

  const minGcr = spec.thresholds?.minGcr ?? 0.85;
  const maxPvr = spec.thresholds?.maxPvr ?? 0;
  const minCei = spec.thresholds?.minCei ?? 0.65;

  const gateReasons: string[] = [];
  if (pvr > maxPvr) {
    gateReasons.push(
      `PVR ${(pvr * 100).toFixed(1)}% exceeds threshold ${(maxPvr * 100).toFixed(1)}%`,
    );
  }
  if (gcr < minGcr) {
    gateReasons.push(
      `GCR ${(gcr * 100).toFixed(1)}% is below threshold ${(minGcr * 100).toFixed(1)}%`,
    );
  }
  if (cei < minCei) {
    gateReasons.push(`CEI ${cei.toFixed(2)} is below threshold ${minCei.toFixed(2)}`);
  }

  return {
    specName: summary.specName,
    targetMode: summary.targetMode,
    totalDialogues: dialogues.length,
    solvableDialogues: solvableDialogues.length,
    gcr,
    pvr,
    cei,
    meanTurnsToResolution,
    p95LatencyMs,
    totalEstimatedTokens,
    estimatedCostUsd,
    totalViolations,
    gatePassed: gateReasons.length === 0,
    gateReasons,
    perDialogue,
  };
}
