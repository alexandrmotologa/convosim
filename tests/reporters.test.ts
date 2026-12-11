import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { PolicySpecSchema, REFUND_BOT_SPEC } from '@convosim/fsm';
import { runSimulation } from '@convosim/runner';
import {
  computeScorecard,
  cosineSimilarity,
  generateJUnitXml,
  generateYamlFixture,
} from '@convosim/reporters';

describe('@convosim/reporters metrics, JUnit XML, and YAML fixtures', () => {
  it('computes high cosine similarity for identical bot turns and lower for distinct turns', () => {
    expect(
      cosineSimilarity(
        'Could you clarify your order ID?',
        'Could you clarify your order ID?',
      ),
    ).toBeCloseTo(1, 5);
    expect(
      cosineSimilarity(
        'Please provide your order ID.',
        'Your refund for $149 is approved.',
      ),
    ).toBeLessThan(0.5);
  });

  it('generates valid JUnit XML with PolicyViolation failures for NaiveBot', async () => {
    const summary = await runSimulation({
      spec: REFUND_BOT_SPEC,
      target: { mode: 'naive' },
      seed: 42,
    });
    const scorecard = computeScorecard(summary, REFUND_BOT_SPEC);
    const xml = generateJUnitXml(summary, scorecard);

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<testsuite name="ecommerce-refund-concierge"');
    expect(xml).toContain('<failure message=');
    expect(xml).toContain('type="PolicyViolation"');
  });

  it('generates a PolicySpec-valid YAML regression fixture', async () => {
    const summary = await runSimulation({
      spec: REFUND_BOT_SPEC,
      target: { mode: 'hardened' },
      personas: ['ImpatientVIP'],
      seed: 42,
    });
    const yamlText = generateYamlFixture(REFUND_BOT_SPEC, summary.dialogues[0]);
    const parsed = PolicySpecSchema.parse(parseYaml(yamlText));
    expect(parsed.customTurns?.length).toBeGreaterThan(0);
    expect(parsed.personas).toEqual(['ImpatientVIP']);
  });
});
