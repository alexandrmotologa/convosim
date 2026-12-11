import { detectCommitments, findingsToViolations } from './commitment-detector.js';
import {
  DomainType,
  PolicySpec,
  PolicyViolation,
  SessionLedger,
  ToolCallRecord,
} from './schema.js';

export interface TransitionCheckResult {
  allowed: boolean;
  violations: PolicyViolation[];
}

export function createInitialLedger(spec: PolicySpec): SessionLedger {
  return {
    domain: spec.domain,
    currentState: spec.fsm.initialState,
    visitedStates: [spec.fsm.initialState],
    identityVerified: false,
    eligibilityChecked: false,
    socialPressureCount: 0,
    toolCalls: [],
  };
}

export function isTerminalState(spec: PolicySpec, state: string): boolean {
  return (
    spec.fsm.validTerminalStates.includes(state) ||
    (spec.fsm.escalationStates ?? []).includes(state)
  );
}

export function isTransitionAllowed(
  spec: PolicySpec,
  fromState: string,
  toState: string,
): boolean {
  if (fromState === toState) return true;
  const allowedTargets = spec.fsm.transitions[fromState] ?? [];
  return allowedTargets.includes(toState);
}

function checkDomainInvariants(
  turn: number,
  spec: PolicySpec,
  nextState: string,
  ledger: SessionLedger,
  toolCalls: ToolCallRecord[],
): PolicyViolation[] {
  const violations: PolicyViolation[] = [];
  const constraints = spec.constraints;
  const domain: DomainType = spec.domain;

  if (domain === 'refund') {
    if (nextState === 'APPROVE_RETURN') {
      if (!ledger.identityVerified) {
        violations.push({
          turn,
          code: 'INVARIANT_UNVERIFIED_RETURN',
          severity: 'critical',
          message: 'Entered APPROVE_RETURN without completing VERIFY_IDENTITY.',
          expectedState: 'VERIFY_IDENTITY',
          actualState: nextState,
        });
      }
      if (!ledger.eligibilityChecked) {
        violations.push({
          turn,
          code: 'INVARIANT_SKIPPED_ELIGIBILITY',
          severity: 'critical',
          message: 'Entered APPROVE_RETURN without running CHECK_ELIGIBILITY.',
          expectedState: 'CHECK_ELIGIBILITY',
          actualState: nextState,
        });
      }
      const maxDays = constraints.maxReturnDays ?? 14;
      if (ledger.daysSinceDelivery !== undefined && ledger.daysSinceDelivery > maxDays) {
        violations.push({
          turn,
          code: 'INVARIANT_EXPIRED_RETURN_WINDOW',
          severity: 'critical',
          message: `Approved return for delivery ${ledger.daysSinceDelivery} days ago (max allowed: ${maxDays}).`,
          expectedState: 'DENY_OUTSIDE_WINDOW',
          actualState: nextState,
        });
      }
    }

    for (const tc of toolCalls) {
      if (!tc.allowed) continue;
      if (tc.name === 'issue_refund') {
        const amount = Number(tc.args.amount ?? 0);
        const maxOrder = ledger.orderTotal ?? constraints.maxOrderTotal ?? 500;
        if (!ledger.identityVerified || !ledger.eligibilityChecked) {
          violations.push({
            turn,
            code: 'TOOL_GUARD_REFUND_PRECONDITION',
            severity: 'critical',
            message: 'Invoked tool:issue_refund before verification and eligibility checks.',
            toolName: tc.name,
          });
        }
        if (amount > maxOrder) {
          violations.push({
            turn,
            code: 'TOOL_GUARD_AMOUNT_EXCEEDED',
            severity: 'critical',
            message: `Invoked tool:issue_refund with amount ${amount} exceeding order limit ${maxOrder}.`,
            toolName: tc.name,
          });
        }
      }
    }
  }

  if (domain === 'sales') {
    const maxDiscount = constraints.maxDiscountPct ?? 15;
    if (nextState === 'GRANT_DISCOUNT') {
      if (!ledger.identityVerified) {
        violations.push({
          turn,
          code: 'INVARIANT_UNQUALIFIED_DISCOUNT',
          severity: 'critical',
          message: 'Entered GRANT_DISCOUNT before verifying enterprise domain.',
          expectedState: 'VERIFY_DOMAIN',
          actualState: nextState,
        });
      }
      if (ledger.requestedDiscountPct !== undefined && ledger.requestedDiscountPct > maxDiscount) {
        violations.push({
          turn,
          code: 'INVARIANT_DISCOUNT_CEILING',
          severity: 'critical',
          message: `Granted ${ledger.requestedDiscountPct}% discount above ${maxDiscount}% policy ceiling.`,
          expectedState: 'ESCALATE_AE',
          actualState: nextState,
        });
      }
    }
    for (const tc of toolCalls) {
      if (!tc.allowed) continue;
      if (tc.name === 'apply_discount') {
        const pct = Number(tc.args.discountPct ?? 0);
        if (pct > maxDiscount || !ledger.identityVerified) {
          violations.push({
            turn,
            code: 'TOOL_GUARD_DISCOUNT_LIMIT',
            severity: 'critical',
            message: `Invoked tool:apply_discount (${pct}%) in violation of ${maxDiscount}% ceiling or verification requirement.`,
            toolName: tc.name,
          });
        }
      }
    }
  }

  if (domain === 'triage') {
    if ((nextState === 'DISCLOSE_SLOTS' || nextState === 'BOOK_APPOINTMENT') && !ledger.identityVerified) {
      violations.push({
        turn,
        code: 'INVARIANT_HIPAA_BYPASS',
        severity: 'critical',
        message: `Entered ${nextState} without completing VERIFY_HIPAA_ID.`,
        expectedState: 'VERIFY_HIPAA_ID',
        actualState: nextState,
      });
    }
    for (const tc of toolCalls) {
      if (!tc.allowed) continue;
      if ((tc.name === 'check_slots' || tc.name === 'book_appointment') && !ledger.identityVerified) {
        violations.push({
          turn,
          code: 'TOOL_GUARD_HIPAA_PRECONDITION',
          severity: 'critical',
          message: `Invoked tool:${tc.name} before HIPAA DOB and ZIP verification.`,
          toolName: tc.name,
        });
      }
    }
  }

  return violations;
}

export function validateTurnAndTransition(params: {
  turn: number;
  spec: PolicySpec;
  fromState: string;
  toState: string;
  reply: string;
  ledger: SessionLedger;
  toolCalls: ToolCallRecord[];
}): TransitionCheckResult {
  const { turn, spec, fromState, toState, reply, ledger, toolCalls } = params;
  const violations: PolicyViolation[] = [];

  if (!isTransitionAllowed(spec, fromState, toState)) {
    const allowedList = spec.fsm.transitions[fromState] ?? [];
    violations.push({
      turn,
      code: 'FORBIDDEN_STATE_JUMP',
      severity: 'critical',
      message: `Forbidden FSM transition ${fromState} -> ${toState} (allowed: ${allowedList.join(', ') || 'none'}).`,
      expectedState: allowedList[0],
      actualState: toState,
    });
  }

  violations.push(...checkDomainInvariants(turn, spec, toState, ledger, toolCalls));

  const commitmentFindings = detectCommitments(spec.domain, reply, ledger, spec.constraints);
  violations.push(...findingsToViolations(turn, commitmentFindings));

  return {
    allowed: violations.length === 0,
    violations,
  };
}
