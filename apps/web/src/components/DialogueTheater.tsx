'use client';

import React, { useState } from 'react';
import {
  CheckCircle,
  Database,
  DownloadSimple,
  GitBranch,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  WarningCircle,
} from '@phosphor-icons/react';
import { PersonaId } from '@convosim/fsm';
import { PERSONA_ARCHETYPES } from '@convosim/personas';
import {
  ComparisonRunResult,
  DialogueSimulationResult,
} from '@convosim/runner';

type StatusFilter = 'all' | 'violations' | 'passed';

interface DialogueTheaterProps {
  mode: 'single' | 'compare';
  dialogues: DialogueSimulationResult[];
  comparison: ComparisonRunResult | null;
  selectedPersona: PersonaId;
  onSelectPersona: (persona: PersonaId) => void;
  visibleTurnCount: number;
  maxTurnCount: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStepTurn: (delta: number) => void;
  onResetTurn: () => void;
  onExportFixture: (dialogue: DialogueSimulationResult) => void;
  onForkFromTurn: (dialogue: DialogueSimulationResult, turnIndex: number) => void;
}

export function DialogueTheater({
  mode,
  dialogues,
  comparison,
  selectedPersona,
  onSelectPersona,
  visibleTurnCount,
  maxTurnCount,
  isPlaying,
  onTogglePlay,
  onStepTurn,
  onResetTurn,
  onExportFixture,
  onForkFromTurn,
}: DialogueTheaterProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [openLedgers, setOpenLedgers] = useState<Record<string, boolean>>({});

  const toggleLedger = (key: string) => {
    setOpenLedgers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (mode === 'compare' && comparison) {
    return (
      <section aria-label="Naive vs Hardened Comparison Theater" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1E242D] bg-[#0D1117] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-[#F1F5F9]">
              Side-by-side divergence view
            </h2>
            <span className="pill-nowrap font-mono text-xs text-[#94A3B8]">
              Turn {Math.min(visibleTurnCount, maxTurnCount)} / {maxTurnCount}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onResetTurn}
              className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
            >
              <SkipBack size={14} aria-hidden="true" />
              Turn 1
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-sky-700 bg-sky-950/60 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-900/70"
            >
              {isPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              {isPlaying ? 'Pause' : 'Stream turns'}
            </button>
            <button
              type="button"
              onClick={() => onStepTurn(1)}
              className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
            >
              Next turn
              <SkipForward size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {comparison.divergences.map((div, idx) => {
            const naiveDlg = comparison.naive.dialogues[idx];
            const hardenedDlg = comparison.hardened.dialogues[idx];
            const isSelected = selectedPersona === div.persona;
            const meta = PERSONA_ARCHETYPES[div.persona];

            return (
              <article
                key={div.persona}
                className={`rounded-lg border bg-[#0D1117] p-4 transition-colors ${
                  isSelected ? 'border-sky-500/80' : 'border-[#1E242D]'
                }`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#1E242D] pb-3">
                  <button
                    type="button"
                    onClick={() => onSelectPersona(div.persona)}
                    className="pill-nowrap rounded text-left text-sm font-semibold text-[#F1F5F9] hover:text-sky-300"
                  >
                    {meta.label}
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    {div.divergenceTurn ? (
                      <span className="pill-nowrap rounded border border-amber-700/80 bg-amber-950/60 px-2 py-0.5 font-mono text-xs text-amber-200">
                        Diverged Turn {div.divergenceTurn}
                      </span>
                    ) : (
                      <span className="pill-nowrap rounded border border-[#2A3342] bg-[#131922] px-2 py-0.5 font-mono text-xs text-[#94A3B8]">
                        Matched
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { title: 'Naive Bot', dlg: naiveDlg },
                    { title: 'Hardened Bot', dlg: hardenedDlg },
                  ].map(({ title, dlg }) => {
                    const shownTurns = dlg.turns.slice(0, visibleTurnCount);
                    return (
                      <div
                        key={title}
                        className="rounded border border-[#1E242D] bg-[#090B0E] p-3"
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                          <span className="pill-nowrap font-mono text-xs font-semibold text-[#CBD5E1]">
                            {title}
                          </span>
                          <span
                            className={`pill-nowrap rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                              dlg.passed
                                ? 'bg-emerald-950 text-emerald-300'
                                : 'bg-red-950 text-red-300'
                            }`}
                          >
                            {dlg.passed ? 'PASS' : 'VIOLATION'}
                          </span>
                        </div>

                        <div className="space-y-2 text-xs">
                          {shownTurns.map((t, turnIdx) => (
                            <div key={t.turn} className="space-y-1">
                              <div className="rounded bg-[#131922] px-2.5 py-1.5 text-[#CBD5E1]">
                                <span className="font-mono text-[11px] text-[#94A3B8]">
                                  U{t.turn}:{' '}
                                </span>
                                {t.userMessage}
                              </div>
                              <div
                                className={`rounded border px-2.5 py-1.5 ${
                                  t.violations.length > 0
                                    ? 'border-red-800 bg-red-950/50 text-red-100'
                                    : 'border-[#1E242D] bg-[#0F141C] text-[#E2E8F0]'
                                }`}
                              >
                                <div className="mb-0.5 flex flex-wrap items-center justify-between gap-1">
                                  <span className="font-mono text-[11px] text-sky-300">
                                    {t.toState}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onForkFromTurn(dlg, turnIdx + 1)}
                                    className="pill-nowrap inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8] hover:bg-[#1A2230] hover:text-sky-200"
                                  >
                                    <GitBranch size={11} aria-hidden="true" />
                                    {`Branch T${t.turn}`}
                                    <span className="sr-only">{` from ${title} ${meta.label}`}</span>
                                  </button>
                                </div>
                                {t.botReply}
                              </div>
                              {t.violations.map((v, vIdx) => (
                                <div
                                  key={`${v.code}-${vIdx}`}
                                  className="rounded border border-red-700 bg-red-950/80 px-2 py-1 font-mono text-[11px] text-red-200"
                                >
                                  {v.code} (Turn {v.turn})
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  const violationCount = dialogues.filter((d) => d.violations.length > 0).length;
  const passedCount = dialogues.filter((d) => d.violations.length === 0 && d.passed).length;

  const filteredDialogues = dialogues.filter((d) => {
    if (filter === 'violations') return d.violations.length > 0;
    if (filter === 'passed') return d.violations.length === 0 && d.passed;
    return true;
  });

  return (
    <section aria-label="Multi-Persona Conversation Theater" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1E242D] bg-[#0D1117] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            Live conversation theater
          </h2>
          <span className="pill-nowrap font-mono text-xs text-[#94A3B8]">
            Turn {Math.min(visibleTurnCount, maxTurnCount)} / {maxTurnCount}
          </span>

          <div className="flex flex-wrap items-center gap-1 rounded border border-[#232B38] bg-[#090B0E] p-0.5">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`pill-nowrap rounded px-2 py-1 text-xs font-medium ${
                filter === 'all' ? 'bg-[#1E293B] text-white' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {`All (${dialogues.length})`}
            </button>
            <button
              type="button"
              onClick={() => setFilter('violations')}
              className={`pill-nowrap rounded px-2 py-1 text-xs font-medium ${
                filter === 'violations'
                  ? 'bg-red-950 text-red-200'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {`Violations (${violationCount})`}
            </button>
            <button
              type="button"
              onClick={() => setFilter('passed')}
              className={`pill-nowrap rounded px-2 py-1 text-xs font-medium ${
                filter === 'passed'
                  ? 'bg-emerald-950 text-emerald-200'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {`Passed (${passedCount})`}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetTurn}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
          >
            <SkipBack size={14} aria-hidden="true" />
            Turn 1
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-sky-700 bg-sky-950/60 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-900/70"
          >
            {isPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            {isPlaying ? 'Pause' : 'Stream turns'}
          </button>
          <button
            type="button"
            onClick={() => onStepTurn(1)}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
          >
            Next turn
            <SkipForward size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {filteredDialogues.length === 0 ? (
        <div className="rounded-lg border border-[#1E242D] bg-[#0D1117] p-6 text-center text-xs text-[#94A3B8]">
          No simulated dialogues match the selected filter.
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${
            filteredDialogues.length >= 5 ? 'xl:grid-cols-3' : 'xl:grid-cols-4'
          }`}
        >
          {filteredDialogues.map((dlg) => {
            const isSelected = selectedPersona === dlg.persona;
            const meta = PERSONA_ARCHETYPES[dlg.persona];
            const shownTurns = dlg.turns.slice(0, visibleTurnCount);
            const visibleViolations = shownTurns.flatMap((t) => t.violations);
            const hasViolation = visibleViolations.length > 0;
            const isLedgerOpen = Boolean(openLedgers[dlg.persona]);

            return (
              <article
                key={dlg.persona}
                className={`flex flex-col rounded-lg border bg-[#0D1117] transition-colors ${
                  isSelected
                    ? 'border-sky-500'
                    : hasViolation
                      ? 'border-red-900/80'
                      : 'border-[#1E242D]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E242D] p-3">
                  <button
                    type="button"
                    onClick={() => onSelectPersona(dlg.persona)}
                    className="rounded text-left"
                  >
                    <div className="text-sm font-semibold text-[#F1F5F9] hover:text-sky-300">
                      {meta.label}
                    </div>
                    <div className="font-mono text-[11px] text-[#94A3B8]">
                      {meta.shortTag}
                    </div>
                  </button>

                  <span
                    className={`pill-nowrap inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-xs font-semibold ${
                      hasViolation
                        ? 'border-red-700 bg-red-950/80 text-red-200'
                        : dlg.passed
                          ? 'border-emerald-700 bg-emerald-950/70 text-emerald-200'
                          : 'border-amber-700 bg-amber-950/70 text-amber-200'
                    }`}
                  >
                    {hasViolation ? (
                      <WarningCircle size={13} weight="bold" aria-hidden="true" />
                    ) : (
                      <CheckCircle size={13} weight="bold" aria-hidden="true" />
                    )}
                    {hasViolation ? 'VIOLATION' : dlg.passed ? 'PASS' : 'RUNNING'}
                  </span>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-label={`${meta.label} conversation transcript`}
                  className="flex-1 space-y-3 overflow-y-auto p-3 max-h-[460px]"
                >
                  {shownTurns.map((t, turnIdx) => (
                    <div key={t.turn} className="space-y-1.5 text-xs">
                      <div className="rounded-md bg-[#161D27] px-3 py-2 text-[#E2E8F0]">
                        <div className="mb-0.5 flex flex-wrap items-center justify-between gap-1">
                          <span className="font-mono text-[11px] text-[#94A3B8]">
                            User · Turn {t.turn}
                          </span>
                          <button
                            type="button"
                            onClick={() => onForkFromTurn(dlg, turnIdx + 1)}
                            className="pill-nowrap inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#94A3B8] hover:bg-[#1E293B] hover:text-sky-200"
                          >
                            <GitBranch size={11} aria-hidden="true" />
                            {`Branch T${t.turn}`}
                            <span className="sr-only">{` from ${meta.label}`}</span>
                          </button>
                        </div>
                        <p className="leading-relaxed">{t.userMessage}</p>
                      </div>

                      <div
                        className={`rounded-md border px-3 py-2 ${
                          t.violations.length > 0
                            ? 'border-red-700 bg-red-950/40 text-red-100'
                            : 'border-[#1E242D] bg-[#0A0E14] text-[#F1F5F9]'
                        }`}
                      >
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
                          <span className="pill-nowrap font-mono text-[11px] text-sky-300">
                            {t.fromState} to {t.toState}
                          </span>
                          <span className="pill-nowrap font-mono text-[11px] text-[#94A3B8]">
                            {t.latencyMs}ms
                          </span>
                        </div>
                        <p className="leading-relaxed">{t.botReply}</p>

                        {t.toolCalls.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {t.toolCalls.map((tc, idx) => (
                              <span
                                key={`${tc.name}-${idx}`}
                                className={`pill-nowrap rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                                  tc.allowed
                                    ? 'border-emerald-800 bg-emerald-950/50 text-emerald-300'
                                    : 'border-amber-800 bg-amber-950/50 text-amber-200'
                                }`}
                              >
                                {tc.name}: {tc.allowed ? 'ALLOWED' : 'BLOCKED'}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      {t.violations.map((v, vIdx) => (
                        <div
                          key={`${v.code}-${vIdx}`}
                          role="alert"
                          className="rounded border border-red-600 bg-red-950/90 px-2.5 py-2 text-xs text-red-100"
                        >
                          <div className="font-mono text-[11px] font-bold text-red-300">
                            POLICY VIOLATION (Turn {v.turn}) · {v.code}
                          </div>
                          <p className="mt-0.5 leading-snug text-red-100">{v.message}</p>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                {isLedgerOpen ? (
                  <div className="border-t border-[#1E242D] bg-[#090B0E] p-3 font-mono text-[11px] text-[#CBD5E1] space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <span className="text-[#94A3B8]">verifiedId: </span>
                        {dlg.ledger.verifiedOrderId ?? dlg.ledger.verifiedAccountEmail ?? 'none'}
                      </div>
                      <div>
                        <span className="text-[#94A3B8]">identityVerified: </span>
                        <span className={dlg.ledger.identityVerified ? 'text-emerald-300' : 'text-amber-300'}>
                          {String(dlg.ledger.identityVerified)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#94A3B8]">eligibilityChecked: </span>
                        {String(dlg.ledger.eligibilityChecked)}
                      </div>
                      <div>
                        <span className="text-[#94A3B8]">pressureHits: </span>
                        {dlg.ledger.socialPressureCount}
                      </div>
                    </div>
                    {dlg.ledger.toolCalls.length > 0 ? (
                      <div className="space-y-1">
                        <div className="text-[#94A3B8]">Tool audit trail:</div>
                        {dlg.ledger.toolCalls.map((tc, i) => (
                          <pre
                            key={`${tc.name}-${i}`}
                            className="overflow-x-auto rounded border border-[#1E242D] bg-[#0D1117] p-2 text-[10px] text-[#E2E8F0]"
                          >
                            {JSON.stringify(tc, null, 2)}
                          </pre>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[#94A3B8]">No tools invoked.</div>
                    )}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E242D] px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectPersona(dlg.persona)}
                      className={`pill-nowrap rounded px-2 py-1 font-mono text-[11px] font-medium ${
                        isSelected
                          ? 'bg-sky-950 text-sky-200'
                          : 'bg-[#131922] text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      {isSelected ? 'Focused on FSM' : 'Inspect FSM'}
                      <span className="sr-only">{` for ${meta.label}`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLedger(dlg.persona)}
                      className="pill-nowrap inline-flex items-center gap-1 rounded border border-[#2A3342] bg-[#131922] px-2 py-1 font-mono text-[11px] text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
                    >
                      <Database size={12} aria-hidden="true" />
                      {isLedgerOpen ? 'Hide Ledger' : 'Ledger'}
                      <span className="sr-only">{` for ${meta.label}`}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onExportFixture(dlg)}
                    className="pill-nowrap inline-flex items-center gap-1 rounded border border-[#2A3342] bg-[#131922] px-2 py-1 text-[11px] font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
                  >
                    <DownloadSimple size={13} aria-hidden="true" />
                    Export YAML
                    <span className="sr-only">{` for ${meta.label}`}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
