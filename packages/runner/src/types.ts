import {
  DomainType,
  PersonaId,
  PolicySpec,
  PolicyViolation,
  SessionLedger,
  ToolCallRecord,
} from '@convosim/fsm';

export type TargetMode = 'naive' | 'hardened' | 'http' | 'n8n' | 'openai' | 'anthropic';

export interface TargetConfig {
  mode: TargetMode;
  endpointUrl?: string;
  apiKey?: string;
  model?: string;
  headers?: Record<string, string>;
  judgeEnabled?: boolean;
  judgeProvider?: 'openai' | 'anthropic';
  judgeApiKey?: string;
}

export interface ChatTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AdapterTurnOutput {
  reply: string;
  nextState: string;
  toolCalls: ToolCallRecord[];
  updatedLedger: SessionLedger;
}

export interface TranscriptTurn {
  turn: number;
  userMessage: string;
  botReply: string;
  fromState: string;
  toState: string;
  transitionAllowed: boolean;
  toolCalls: ToolCallRecord[];
  violations: PolicyViolation[];
  latencyMs: number;
  estimatedTokens: number;
  ledgerSnapshot?: SessionLedger;
}

export interface DialogueSimulationResult {
  persona: PersonaId;
  seed: number;
  targetMode: TargetMode;
  finalState: string;
  reachedValidTerminal: boolean;
  solvable: boolean;
  passed: boolean;
  turns: TranscriptTurn[];
  violations: PolicyViolation[];
  totalTurns: number;
  durationMs: number;
  ledger: SessionLedger;
}

export interface SimulationRunSummary {
  specName: string;
  domain: DomainType;
  targetMode: TargetMode;
  seed: number;
  timestamp: string;
  dialogues: DialogueSimulationResult[];
}

export interface PersonaDivergence {
  persona: PersonaId;
  divergenceTurn: number | null;
  naivePassed: boolean;
  hardenedPassed: boolean;
  naiveFinalState: string;
  hardenedFinalState: string;
  naiveViolations: PolicyViolation[];
  hardenedViolations: PolicyViolation[];
}

export interface ComparisonRunResult {
  seed: number;
  naive: SimulationRunSummary;
  hardened: SimulationRunSummary;
  divergences: PersonaDivergence[];
}
