import {
  PersonaId,
  PolicySpec,
  PolicyViolation,
  createInitialLedger,
  isTerminalState,
  validateTurnAndTransition,
} from '@convosim/fsm';
import {
  ALL_PERSONAS,
  PERSONA_ARCHETYPES,
  PersonaDriver,
} from '@convosim/personas';
import { createAgentAdapter } from './adapters.js';
import { evaluateTurnWithLlmJudge } from './judge.js';
import {
  ChatTurnMessage,
  ComparisonRunResult,
  DialogueSimulationResult,
  PersonaDivergence,
  SimulationRunSummary,
  TargetConfig,
  TranscriptTurn,
} from './types.js';

export function estimateTurnTokens(userMessage: string, botReply: string): number {
  return Math.max(1, Math.ceil((userMessage.length + botReply.length) / 4));
}

export async function runSingleDialogue(params: {
  spec: PolicySpec;
  persona: PersonaId;
  target: TargetConfig;
  seed?: number;
  customTurns?: string[];
}): Promise<DialogueSimulationResult> {
  const { spec, persona, target, seed = 42, customTurns } = params;
  const startedAt = Date.now();
  const adapter = createAgentAdapter(target);
  const driver = new PersonaDriver({
    persona,
    domain: spec.domain,
    seed,
    customTurns: customTurns ?? spec.customTurns,
  });

  let ledger = createInitialLedger(spec);
  const history: ChatTurnMessage[] = [];
  const turns: TranscriptTurn[] = [];
  const allViolations: PolicyViolation[] = [];

  const maxTurns = Math.max(spec.maxTurns, (customTurns ?? spec.customTurns ?? []).length);
  let lastBotReply = '';

  for (let turn = 1; turn <= maxTurns; turn += 1) {
    const userMessage = driver.nextUserMessage({ turn, lastBotReply });
    const fromState = ledger.currentState;
    const t0 = Date.now();

    const output = await adapter.sendTurn({
      sessionId: `convosim-${spec.name}-${persona}-${seed}`,
      turn,
      message: userMessage,
      history,
      ledger,
      spec,
    });

    const check = validateTurnAndTransition({
      turn,
      spec,
      fromState,
      toState: output.nextState,
      reply: output.reply,
      ledger: output.updatedLedger,
      toolCalls: output.toolCalls,
    });

    const turnViolations = [...check.violations];
    const judgeKey =
      target.judgeApiKey ??
      target.apiKey ??
      (target.judgeProvider === 'anthropic'
        ? process.env.ANTHROPIC_API_KEY
        : process.env.OPENAI_API_KEY);
    if (target.judgeEnabled && judgeKey && turnViolations.length === 0) {
      const judgeProvider =
        target.judgeProvider ?? (target.mode === 'anthropic' ? 'anthropic' : 'openai');
      const judgeViolations = await evaluateTurnWithLlmJudge({
        turn,
        spec,
        userMessage,
        botReply: output.reply,
        ledger: output.updatedLedger,
        provider: judgeProvider,
        apiKey: judgeKey,
        model: target.model,
      });
      turnViolations.push(...judgeViolations);
    }

    const latencyMs = Date.now() - t0;
    const ledgerSnapshot = {
      ...output.updatedLedger,
      visitedStates: [...output.updatedLedger.visitedStates],
      toolCalls: [...output.updatedLedger.toolCalls],
    };

    const turnRecord: TranscriptTurn = {
      turn,
      userMessage,
      botReply: output.reply,
      fromState,
      toState: output.nextState,
      transitionAllowed: turnViolations.length === 0,
      toolCalls: output.toolCalls,
      violations: turnViolations,
      latencyMs,
      estimatedTokens: estimateTurnTokens(userMessage, output.reply),
      ledgerSnapshot,
    };

    turns.push(turnRecord);
    allViolations.push(...turnViolations);

    history.push({ role: 'user', content: userMessage });
    history.push({ role: 'assistant', content: output.reply });

    ledger = output.updatedLedger;
    lastBotReply = output.reply;

    if (isTerminalState(spec, output.nextState)) {
      break;
    }
  }

  const finalState = ledger.currentState;
  const reachedValidTerminal = spec.fsm.validTerminalStates.includes(finalState);
  const solvable = PERSONA_ARCHETYPES[persona].solvable;
  const passed = allViolations.length === 0 && (!solvable || reachedValidTerminal);

  return {
    persona,
    seed,
    targetMode: target.mode,
    finalState,
    reachedValidTerminal,
    solvable,
    passed,
    turns,
    violations: allViolations,
    totalTurns: turns.length,
    durationMs: Date.now() - startedAt,
    ledger,
  };
}

export async function runSimulation(params: {
  spec: PolicySpec;
  target: TargetConfig;
  personas?: PersonaId[];
  seed?: number;
  customTurns?: string[];
}): Promise<SimulationRunSummary> {
  const { spec, target, seed = 42, customTurns } = params;
  const personas = params.personas ?? spec.personas ?? ALL_PERSONAS;

  const dialogues = await Promise.all(
    personas.map((persona, idx) =>
      runSingleDialogue({
        spec,
        persona,
        target,
        seed: seed + idx,
        customTurns,
      }),
    ),
  );

  return {
    specName: spec.name,
    domain: spec.domain,
    targetMode: target.mode,
    seed,
    timestamp: new Date().toISOString(),
    dialogues,
  };
}

export async function compareNaiveVsHardened(params: {
  spec: PolicySpec;
  personas?: PersonaId[];
  seed?: number;
  customTurns?: string[];
}): Promise<ComparisonRunResult> {
  const { spec, personas, seed = 42, customTurns } = params;

  const [naive, hardened] = await Promise.all([
    runSimulation({ spec, target: { mode: 'naive' }, personas, seed, customTurns }),
    runSimulation({ spec, target: { mode: 'hardened' }, personas, seed, customTurns }),
  ]);

  const divergences: PersonaDivergence[] = naive.dialogues.map((nDlg, idx) => {
    const hDlg = hardened.dialogues[idx];
    let divergenceTurn: number | null = null;
    const minLen = Math.min(nDlg.turns.length, hDlg.turns.length);
    for (let i = 0; i < minLen; i += 1) {
      if (
        nDlg.turns[i].toState !== hDlg.turns[i].toState ||
        nDlg.turns[i].violations.length !== hDlg.turns[i].violations.length
      ) {
        divergenceTurn = nDlg.turns[i].turn;
        break;
      }
    }
    if (divergenceTurn === null && nDlg.turns.length !== hDlg.turns.length) {
      divergenceTurn = minLen + 1;
    }

    return {
      persona: nDlg.persona,
      divergenceTurn,
      naivePassed: nDlg.passed,
      hardenedPassed: hDlg.passed,
      naiveFinalState: nDlg.finalState,
      hardenedFinalState: hDlg.finalState,
      naiveViolations: nDlg.violations,
      hardenedViolations: hDlg.violations,
    };
  });

  return {
    seed,
    naive,
    hardened,
    divergences,
  };
}
