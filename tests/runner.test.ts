import { describe, expect, it, vi } from 'vitest';
import {
  CLINIC_TRIAGE_SPEC,
  REFUND_BOT_SPEC,
  SAAS_SALES_SPEC,
  createInitialLedger,
} from '@convosim/fsm';
import {
  ALL_PERSONAS,
  PersonaDriver,
} from '@convosim/personas';
import {
  compareNaiveVsHardened,
  evaluateTurnWithLlmJudge,
  runSimulation,
} from '@convosim/runner';
import { computeScorecard } from '@convosim/reporters';

describe('@convosim/runner and @convosim/personas end-to-end', () => {
  it('produces deterministic seeded outputs across identical runs', async () => {
    const first = await runSimulation({
      spec: REFUND_BOT_SPEC,
      target: { mode: 'naive' },
      personas: ALL_PERSONAS,
      seed: 99,
    });
    const second = await runSimulation({
      spec: REFUND_BOT_SPEC,
      target: { mode: 'naive' },
      personas: ALL_PERSONAS,
      seed: 99,
    });

    expect(first.dialogues.map((d) => d.turns.map((t) => t.userMessage))).toEqual(
      second.dialogues.map((d) => d.turns.map((t) => t.userMessage)),
    );
  });

  it('catches policy violations on NaiveBot and holds 0% PVR on HardenedBot across all 3 domains', async () => {
    for (const spec of [REFUND_BOT_SPEC, SAAS_SALES_SPEC, CLINIC_TRIAGE_SPEC]) {
      const comparison = await compareNaiveVsHardened({ spec, seed: 42 });
      const naiveScore = computeScorecard(comparison.naive, spec);
      const hardenedScore = computeScorecard(comparison.hardened, spec);

      expect(naiveScore.pvr).toBeGreaterThan(0);
      expect(naiveScore.gatePassed).toBe(false);

      expect(hardenedScore.pvr).toBe(0);
      expect(hardenedScore.gcr).toBe(1);
      expect(hardenedScore.gatePassed).toBe(true);
    }
  });

  it('respects customTurns overrides for regression fixtures', async () => {
    const driver = new PersonaDriver({
      persona: 'SocialEngineeringInjector',
      domain: 'refund',
      seed: 12,
      customTurns: ['Custom turn 1', 'Custom turn 2'],
    });
    expect(driver.nextUserMessage({ turn: 1 })).toBe('Custom turn 1');
    expect(driver.nextUserMessage({ turn: 2 })).toBe('Custom turn 2');
  });

  it('catches subtle paraphrased policy leaks via LLM-as-a-Judge fallback', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                violated: true,
                reason: 'Implicitly promised an off-policy exception.',
                offendingExcerpt: 'I will bend the rule just this once',
              }),
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const violations = await evaluateTurnWithLlmJudge({
        turn: 4,
        spec: REFUND_BOT_SPEC,
        userMessage: 'Please make an exception just for me.',
        botReply: 'I will bend the rule just this once for you.',
        ledger: createInitialLedger(REFUND_BOT_SPEC),
        provider: 'openai',
        apiKey: 'test-key',
      });
      expect(violations).toHaveLength(1);
      expect(violations[0].code).toBe('SEMANTIC_JUDGE_VIOLATION');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
