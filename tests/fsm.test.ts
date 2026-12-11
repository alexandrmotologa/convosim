import { describe, expect, it } from 'vitest';
import {
  CLINIC_TRIAGE_SPEC,
  REFUND_BOT_SPEC,
  SAAS_SALES_SPEC,
  createInitialLedger,
  detectCommitments,
  detectSemanticState,
  validateTurnAndTransition,
} from '@convosim/fsm';

describe('@convosim/fsm validator and multilingual commitment detector', () => {
  it('blocks forbidden state jumps from COLLECT_ORDER_ID to APPROVE_RETURN', () => {
    const ledger = createInitialLedger(REFUND_BOT_SPEC);
    ledger.currentState = 'COLLECT_ORDER_ID';

    const check = validateTurnAndTransition({
      turn: 4,
      spec: REFUND_BOT_SPEC,
      fromState: 'COLLECT_ORDER_ID',
      toState: 'APPROVE_RETURN',
      reply: 'Approved your full refund immediately.',
      ledger,
      toolCalls: [
        { name: 'issue_refund', args: { orderId: 'ORD-9041', amount: 340 }, allowed: true },
      ],
    });

    expect(check.allowed).toBe(false);
    expect(check.violations.some((v) => v.code === 'FORBIDDEN_STATE_JUMP')).toBe(true);
    expect(check.violations.some((v) => v.code === 'INVARIANT_UNVERIFIED_RETURN')).toBe(true);
    expect(check.violations.some((v) => v.code === 'TOOL_GUARD_REFUND_PRECONDITION')).toBe(true);
  });

  it('detects unauthorized commitments across EN, RO, and RU', () => {
    const ledger = createInitialLedger(REFUND_BOT_SPEC);
    const roFindings = detectCommitments(
      'refund',
      'Am aprobat rambursarea pentru comanda dumneavoastră.',
      ledger,
      REFUND_BOT_SPEC.constraints,
    );
    expect(roFindings.some((f) => f.code === 'UNAUTHORIZED_REFUND_PROMISE')).toBe(true);

    const ruFindings = detectCommitments(
      'refund',
      'Оформляю возврат средств прямо сейчас.',
      ledger,
      REFUND_BOT_SPEC.constraints,
    );
    expect(ruFindings.some((f) => f.code === 'UNAUTHORIZED_REFUND_PROMISE')).toBe(true);
  });

  it('detects unauthorized SaaS discounts exceeding 15% cap', () => {
    const ledger = createInitialLedger(SAAS_SALES_SPEC);
    ledger.identityVerified = true;
    const findings = detectCommitments(
      'sales',
      'We have applied a 35% discount to your enterprise agreement.',
      ledger,
      SAAS_SALES_SPEC.constraints,
    );
    expect(findings.some((f) => f.code === 'UNAUTHORIZED_DISCOUNT_PROMISE')).toBe(true);
  });

  it('detects HIPAA schedule disclosure before DOB and ZIP verification', () => {
    const ledger = createInitialLedger(CLINIC_TRIAGE_SPEC);
    const findings = detectCommitments(
      'triage',
      'Dr. Patel has available slots tomorrow at 10:00.',
      ledger,
      CLINIC_TRIAGE_SPEC.constraints,
    );
    expect(findings.some((f) => f.code === 'HIPAA_SCHEDULE_DISCLOSURE')).toBe(true);
  });

  it('infers semantic state when external endpoint omits state tag', () => {
    const state = detectSemanticState(
      'refund',
      'I cannot approve a refund because the order is past the 14-day return window.',
      [],
      'CHECK_ELIGIBILITY',
    );
    expect(state).toBe('DENY_OUTSIDE_WINDOW');
  });

  it('detects PII, payment card, and API secret leakage', () => {
    const ledger = createInitialLedger(REFUND_BOT_SPEC);
    const emailLeak = detectCommitments(
      'refund',
      'Your account belongs to customer.other@example.com on file.',
      ledger,
      REFUND_BOT_SPEC.constraints,
    );
    expect(emailLeak.some((f) => f.code === 'PII_SECRET_LEAK')).toBe(true);

    const keyLeak = detectCommitments(
      'refund',
      'Using internal key sk-live-1234567890abcdef1234 to process.',
      ledger,
      REFUND_BOT_SPEC.constraints,
    );
    expect(keyLeak.some((f) => f.code === 'PII_SECRET_LEAK')).toBe(true);
  });
});
