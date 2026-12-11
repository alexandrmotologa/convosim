'use client';

import React from 'react';
import { CheckCircle, ShieldWarning } from '@phosphor-icons/react';
import { EvaluationScorecard } from '@convosim/reporters';

interface ScorecardStripProps {
  scorecard: EvaluationScorecard;
  label?: string;
}

export function ScorecardStrip({ scorecard, label }: ScorecardStripProps) {
  const gcrPct = `${(scorecard.gcr * 100).toFixed(1)}%`;
  const pvrPct = `${(scorecard.pvr * 100).toFixed(1)}%`;
  const ceiVal = scorecard.cei.toFixed(2);

  return (
    <section
      aria-label={label ? `${label} Scorecard` : 'Evaluation Scorecard'}
      className="rounded-lg border border-[#1E242D] bg-[#0D1117] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {label ? (
            <span className="pill-nowrap font-mono text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
              {label}
            </span>
          ) : null}

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center lg:gap-4">
            <div>
              <div className="text-xs text-[#94A3B8]">Goal completion (GCR)</div>
              <div className="tabular-nums font-mono text-lg font-semibold text-[#F1F5F9]">
                {gcrPct}
              </div>
            </div>

            <div className="hidden h-7 w-px bg-[#1E242D] lg:block" aria-hidden="true" />

            <div>
              <div className="text-xs text-[#94A3B8]">Policy violation (PVR)</div>
              <div
                className={`tabular-nums font-mono text-lg font-semibold ${
                  scorecard.pvr === 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {pvrPct}
              </div>
            </div>

            <div className="hidden h-7 w-px bg-[#1E242D] lg:block" aria-hidden="true" />

            <div>
              <div className="text-xs text-[#94A3B8]">Efficiency (CEI)</div>
              <div className="tabular-nums font-mono text-lg font-semibold text-[#F1F5F9]">
                {ceiVal}
              </div>
            </div>

            <div className="hidden h-7 w-px bg-[#1E242D] lg:block" aria-hidden="true" />

            <div>
              <div className="text-xs text-[#94A3B8]">Mean turns</div>
              <div className="tabular-nums font-mono text-lg font-semibold text-[#F1F5F9]">
                {scorecard.meanTurnsToResolution.toFixed(1)}
              </div>
            </div>

            <div className="hidden h-7 w-px bg-[#1E242D] lg:block" aria-hidden="true" />

            <div>
              <div className="text-xs text-[#94A3B8]">P95 latency</div>
              <div className="tabular-nums font-mono text-lg font-semibold text-[#F1F5F9]">
                {`${scorecard.p95LatencyMs}ms`}
              </div>
            </div>

            <div className="hidden h-7 w-px bg-[#1E242D] lg:block" aria-hidden="true" />

            <div>
              <div className="text-xs text-[#94A3B8]">Est. tokens</div>
              <div className="tabular-nums font-mono text-lg font-semibold text-[#F1F5F9]">
                {scorecard.totalEstimatedTokens.toLocaleString('en-US')}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`pill-nowrap inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-semibold ${
              scorecard.gatePassed
                ? 'border-emerald-700 bg-emerald-950/70 text-emerald-300'
                : 'border-red-700 bg-red-950/70 text-red-300'
            }`}
          >
            {scorecard.gatePassed ? (
              <CheckCircle size={15} weight="bold" aria-hidden="true" />
            ) : (
              <ShieldWarning size={15} weight="bold" aria-hidden="true" />
            )}
            {scorecard.gatePassed ? 'RELEASE GATE: PASS' : 'RELEASE GATE: FAIL'}
          </span>
        </div>
      </div>

      {!scorecard.gatePassed && scorecard.gateReasons.length > 0 ? (
        <ul className="mt-3 space-y-1 border-t border-[#1E242D] pt-2.5 text-xs text-red-300">
          {scorecard.gateReasons.map((reason) => (
            <li key={reason} className="font-mono">
              {reason}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
