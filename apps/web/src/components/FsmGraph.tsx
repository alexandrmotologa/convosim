'use client';

import React from 'react';
import { PolicySpec, StateGraphNode } from '@convosim/fsm';
import { DialogueSimulationResult, TranscriptTurn } from '@convosim/runner';

interface FsmGraphProps {
  spec: PolicySpec;
  nodes: StateGraphNode[];
  activeDialogue: DialogueSimulationResult | null;
  compareHardenedDialogue?: DialogueSimulationResult | null;
  manualTurns?: TranscriptTurn[];
  graphSource: 'simulation' | 'manual';
  onSelectGraphSource?: (source: 'simulation' | 'manual') => void;
  visibleTurnCount: number;
}

export function FsmGraph({
  spec,
  nodes,
  activeDialogue,
  compareHardenedDialogue,
  manualTurns = [],
  graphSource,
  onSelectGraphSource,
  visibleTurnCount,
}: FsmGraphProps) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const isManual = graphSource === 'manual' && manualTurns.length > 0;
  const primaryTurns = isManual
    ? manualTurns
    : activeDialogue
      ? activeDialogue.turns.slice(0, visibleTurnCount)
      : [];

  const hardenedTurns =
    !isManual && compareHardenedDialogue
      ? compareHardenedDialogue.turns.slice(0, visibleTurnCount)
      : [];

  const visitedStates = new Set<string>([spec.fsm.initialState]);
  const hardenedVisitedStates = new Set<string>([spec.fsm.initialState]);
  const traversedEdges = new Set<string>();
  const hardenedEdges = new Set<string>();
  const forbiddenJumps: Array<{ from: string; to: string; turn: number; code: string }> = [];

  for (const t of primaryTurns) {
    visitedStates.add(t.fromState);
    visitedStates.add(t.toState);
    const key = `${t.fromState}->${t.toState}`;
    if (t.violations.length > 0) {
      forbiddenJumps.push({
        from: t.fromState,
        to: t.toState,
        turn: t.turn,
        code: t.violations[0].code,
      });
    } else {
      traversedEdges.add(key);
    }
  }

  for (const t of hardenedTurns) {
    hardenedVisitedStates.add(t.fromState);
    hardenedVisitedStates.add(t.toState);
    if (t.violations.length === 0) {
      hardenedEdges.add(`${t.fromState}->${t.toState}`);
    }
  }

  const currentState =
    primaryTurns.length > 0
      ? primaryTurns[primaryTurns.length - 1].toState
      : spec.fsm.initialState;

  const hardenedCurrentState =
    hardenedTurns.length > 0
      ? hardenedTurns[hardenedTurns.length - 1].toState
      : null;

  const allowedEdges: Array<{ from: string; to: string }> = [];
  for (const [from, targets] of Object.entries(spec.fsm.transitions)) {
    for (const to of targets) {
      allowedEdges.push({ from, to });
    }
  }

  return (
    <section
      aria-label="Policy Finite State Machine Graph"
      className="rounded-lg border border-[#1E242D] bg-[#0D1117] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            Policy state graph
          </h2>

          {isManual ? (
            <span className="pill-nowrap rounded border border-sky-700 bg-sky-950/70 px-2 py-0.5 font-mono text-xs text-sky-200">
              Manual Injector Session
            </span>
          ) : activeDialogue ? (
            <span className="pill-nowrap rounded border border-[#2A3342] bg-[#131922] px-2 py-0.5 font-mono text-xs text-[#CBD5E1]">
              {activeDialogue.persona}
            </span>
          ) : null}

          {hardenedCurrentState ? (
            <>
              <span className="pill-nowrap rounded border border-red-800/80 bg-red-950/60 px-2 py-0.5 font-mono text-xs text-red-200">
                Naive: {currentState}
              </span>
              <span className="pill-nowrap rounded border border-emerald-800/80 bg-emerald-950/60 px-2 py-0.5 font-mono text-xs text-emerald-200">
                Hardened: {hardenedCurrentState}
              </span>
            </>
          ) : (
            <span className="pill-nowrap rounded border border-[#2A3342] bg-[#131922] px-2 py-0.5 font-mono text-xs text-sky-300">
              State: {currentState}
            </span>
          )}

          {manualTurns.length > 0 && onSelectGraphSource ? (
            <button
              type="button"
              onClick={() =>
                onSelectGraphSource(graphSource === 'manual' ? 'simulation' : 'manual')
              }
              className="pill-nowrap rounded border border-[#2A3342] bg-[#131922] px-2 py-0.5 font-mono text-xs text-[#CBD5E1] hover:border-sky-600 hover:text-white"
            >
              {graphSource === 'manual' ? 'Show simulation graph' : 'Focus manual session'}
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
          <span className="pill-nowrap inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
            {hardenedCurrentState ? 'Hardened / Valid path' : 'Valid path'}
          </span>
          <span className="pill-nowrap inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" />
            Policy violation jump
          </span>
          <span className="pill-nowrap inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />
            Escalation
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox="0 0 780 265"
          className="h-auto min-w-[520px] w-full select-none"
          role="img"
          aria-label={`State machine transitions for ${spec.name}`}
        >
          <defs>
            <marker
              id="arrow-neutral"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill="#475569" />
            </marker>
            <marker
              id="arrow-active"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill="#10B981" />
            </marker>
            <marker
              id="arrow-hardened"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill="#38BDF8" />
            </marker>
            <marker
              id="arrow-violation"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill="#EF4444" />
            </marker>
          </defs>

          {allowedEdges.map(({ from, to }) => {
            const a = nodeMap.get(from);
            const b = nodeMap.get(to);
            if (!a || !b) return null;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const padStart = 44;
            const padEnd = 48;
            const x1 = a.x + (dx / len) * padStart;
            const y1 = a.y + (dy / len) * (a.y === b.y ? 0 : 18);
            const x2 = b.x - (dx / len) * padEnd;
            const y2 = b.y - (dy / len) * (a.y === b.y ? 0 : 20);
            const isTraversed = traversedEdges.has(`${from}->${to}`);
            const isHardenedTraversed = hardenedEdges.has(`${from}->${to}`);

            return (
              <line
                key={`${from}-${to}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={
                  isHardenedTraversed && !isTraversed
                    ? '#38BDF8'
                    : isTraversed || isHardenedTraversed
                      ? '#10B981'
                      : '#334155'
                }
                strokeWidth={isTraversed || isHardenedTraversed ? 2.5 : 1.5}
                markerEnd={
                  isHardenedTraversed && !isTraversed
                    ? 'url(#arrow-hardened)'
                    : isTraversed || isHardenedTraversed
                      ? 'url(#arrow-active)'
                      : 'url(#arrow-neutral)'
                }
              />
            );
          })}

          {forbiddenJumps.map((jump, index) => {
            const a = nodeMap.get(jump.from);
            const b = nodeMap.get(jump.to);
            if (!a || !b) return null;
            const midX = (a.x + b.x) / 2;
            const curveY = Math.min(a.y, b.y) - 52 - index * 10;
            const pathD =
              jump.from === jump.to
                ? `M ${a.x - 16} ${a.y - 20} C ${a.x - 30} ${a.y - 65}, ${a.x + 30} ${a.y - 65}, ${a.x + 16} ${a.y - 20}`
                : `M ${a.x} ${a.y - 20} Q ${midX} ${curveY} ${b.x} ${b.y - 20}`;

            return (
              <g key={`violation-${jump.turn}-${index}`}>
                <path
                  d={pathD}
                  fill="none"
                  stroke="#EF4444"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  markerEnd="url(#arrow-violation)"
                />
                <rect
                  x={midX - 58}
                  y={Math.max(4, curveY - 14)}
                  width={116}
                  height={20}
                  rx={4}
                  fill="#450A0A"
                  stroke="#EF4444"
                  strokeWidth={1}
                />
                <text
                  x={midX}
                  y={Math.max(18, curveY)}
                  textAnchor="middle"
                  fill="#FCA5A5"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                  fontWeight="600"
                >
                  {`T${jump.turn}: VIOLATION`}
                </text>
              </g>
            );
          })}

          {nodes.map((node) => {
            const isCurrent = node.id === currentState;
            const isHardenedCurrent = node.id === hardenedCurrentState;
            const isVisited =
              visitedStates.has(node.id) || hardenedVisitedStates.has(node.id);
            const hasViolationAtNode = forbiddenJumps.some((j) => j.to === node.id);

            let fill = '#111827';
            let stroke = '#334155';
            let textFill = '#CBD5E1';

            if (hasViolationAtNode) {
              fill = '#3B0A0A';
              stroke = '#EF4444';
              textFill = '#FECACA';
            } else if (isHardenedCurrent) {
              fill = node.kind === 'escalation' ? '#3B2806' : '#064E3B';
              stroke = node.kind === 'escalation' ? '#F59E0B' : '#10B981';
              textFill = '#F8FAFC';
            } else if (isCurrent) {
              fill = node.kind === 'escalation' ? '#3B2806' : '#064E3B';
              stroke = node.kind === 'escalation' ? '#F59E0B' : '#10B981';
              textFill = '#F8FAFC';
            } else if (isVisited) {
              fill = '#0F2922';
              stroke = '#059669';
              textFill = '#D1FAE5';
            }

            return (
              <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                <rect
                  x={-54}
                  y={-20}
                  width={108}
                  height={40}
                  rx={6}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={
                    isCurrent || isHardenedCurrent || hasViolationAtNode ? 2.2 : 1.25
                  }
                />
                <text
                  x={0}
                  y={4}
                  textAnchor="middle"
                  fill={textFill}
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  fontWeight={isCurrent || isHardenedCurrent ? '700' : '500'}
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
