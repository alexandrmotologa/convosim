'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowsLeftRight,
  Code,
  Copy,
  DownloadSimple,
  FileText,
  Play,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import {
  DOMAIN_PRESETS,
  DomainType,
  PersonaId,
  PolicySpec,
  SessionLedger,
  StateGraphNode,
  createInitialLedger,
} from '@convosim/fsm';
import {
  ALL_PERSONAS,
  DEFAULT_THEATER_PERSONAS,
  PERSONA_ARCHETYPES,
} from '@convosim/personas';
import {
  ComparisonRunResult,
  DialogueSimulationResult,
  SimulationRunSummary,
  TranscriptTurn,
} from '@convosim/runner';
import { EvaluationScorecard } from '@convosim/reporters';
import { FsmGraph } from './FsmGraph';
import { ScorecardStrip } from './ScorecardStrip';
import { DialogueTheater } from './DialogueTheater';
import { ForkSessionPayload, TurnInjector } from './TurnInjector';
import { PolicyEditorDrawer } from './PolicyEditorDrawer';

export interface InitialTheaterData {
  spec: PolicySpec;
  summary: SimulationRunSummary;
  scorecard: EvaluationScorecard;
  nodes: StateGraphNode[];
}

interface TheaterWorkspaceProps {
  initialData: InitialTheaterData;
}

type UiBotMode = 'naive' | 'hardened' | 'compare' | 'http' | 'n8n' | 'openai' | 'anthropic';

export function TheaterWorkspace({ initialData }: TheaterWorkspaceProps) {
  const [domain, setDomain] = useState<Exclude<DomainType, 'custom'>>('refund');
  const [customSpecOverride, setCustomSpecOverride] = useState<PolicySpec | null>(null);
  const [botMode, setBotMode] = useState<UiBotMode>('naive');
  const [personaGroup, setPersonaGroup] = useState<'4-adversarial' | 'all-6'>('4-adversarial');
  const [seed, setSeed] = useState<number>(42);

  const [showAdapterDrawer, setShowAdapterDrawer] = useState(false);
  const [showPolicyDrawer, setShowPolicyDrawer] = useState(false);
  const [endpointUrl, setEndpointUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [judgeEnabled, setJudgeEnabled] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);

  const [spec, setSpec] = useState<PolicySpec>(initialData.spec);
  const [nodes, setNodes] = useState<StateGraphNode[]>(initialData.nodes);
  const [summary, setSummary] = useState<SimulationRunSummary | null>(initialData.summary);
  const [scorecard, setScorecard] = useState<EvaluationScorecard | null>(initialData.scorecard);
  const [comparison, setComparison] = useState<ComparisonRunResult | null>(null);
  const [compareScorecards, setCompareScorecards] = useState<{
    naive: EvaluationScorecard;
    hardened: EvaluationScorecard;
  } | null>(null);

  const [selectedPersona, setSelectedPersona] = useState<PersonaId>(
    initialData.summary.dialogues[0]?.persona ?? 'ImpatientVIP',
  );
  const [graphSource, setGraphSource] = useState<'simulation' | 'manual'>('simulation');
  const [manualTurns, setManualTurns] = useState<TranscriptTurn[]>([]);
  const [forkPayload, setForkPayload] = useState<ForkSessionPayload | null>(null);

  const [visibleTurnCount, setVisibleTurnCount] = useState<number>(8);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const activeDialogues = useMemo(() => {
    if (botMode === 'compare' && comparison) {
      return comparison.naive.dialogues;
    }
    return summary?.dialogues ?? [];
  }, [botMode, comparison, summary]);

  const maxTurnCount = useMemo(() => {
    if (botMode === 'compare' && comparison) {
      return Math.max(
        1,
        ...comparison.naive.dialogues.map((d) => d.turns.length),
        ...comparison.hardened.dialogues.map((d) => d.turns.length),
      );
    }
    return Math.max(1, ...activeDialogues.map((d) => d.turns.length));
  }, [botMode, comparison, activeDialogues]);

  const activeDialogueForGraph = useMemo(() => {
    if (botMode === 'compare' && comparison) {
      return (
        comparison.naive.dialogues.find((d) => d.persona === selectedPersona) ??
        comparison.naive.dialogues[0] ??
        null
      );
    }
    return (
      activeDialogues.find((d) => d.persona === selectedPersona) ??
      activeDialogues[0] ??
      null
    );
  }, [botMode, comparison, activeDialogues, selectedPersona]);

  const compareHardenedDialogue = useMemo(() => {
    if (botMode !== 'compare' || !comparison) return null;
    return (
      comparison.hardened.dialogues.find((d) => d.persona === selectedPersona) ??
      comparison.hardened.dialogues[0] ??
      null
    );
  }, [botMode, comparison, selectedPersona]);

  useEffect(() => {
    if (!isPlaying) return;
    if (visibleTurnCount >= maxTurnCount) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setVisibleTurnCount((c) => Math.min(maxTurnCount, c + 1));
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isPlaying, visibleTurnCount, maxTurnCount]);

  const runEvaluation = async (
    nextDomain = domain,
    nextBotMode = botMode,
    nextPersonaGroup = personaGroup,
    nextSeed = seed,
    animate = true,
    overrideSpec: PolicySpec | null = customSpecOverride,
  ) => {
    setLoading(true);
    setError(null);
    setGraphSource('simulation');
    const personas =
      nextPersonaGroup === 'all-6' ? ALL_PERSONAS : DEFAULT_THEATER_PERSONAS;

    try {
      if (nextBotMode === 'compare') {
        const res = await fetch('/api/compare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            domain: nextDomain,
            customSpec: overrideSpec ?? undefined,
            personas,
            seed: nextSeed,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Comparison failed');
        setSpec(data.spec);
        setNodes(data.nodes);
        setComparison(data.comparison);
        setCompareScorecards({
          naive: data.naiveScorecard,
          hardened: data.hardenedScorecard,
        });
        setSummary(null);
        setScorecard(null);
        setSelectedPersona(data.comparison.naive.dialogues[0]?.persona ?? 'ImpatientVIP');
      } else {
        const res = await fetch('/api/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            domain: nextDomain,
            customSpec: overrideSpec ?? undefined,
            botMode: nextBotMode,
            personas,
            seed: nextSeed,
            endpointUrl: endpointUrl.trim() || undefined,
            apiKey: apiKey.trim() || undefined,
            model: model.trim() || undefined,
            judgeEnabled,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Simulation failed');
        setSpec(data.spec);
        setNodes(data.nodes);
        setSummary(data.summary);
        setScorecard(data.scorecard);
        setComparison(null);
        setCompareScorecards(null);
        setSelectedPersona(data.summary.dialogues[0]?.persona ?? 'ImpatientVIP');
      }

      if (animate) {
        setVisibleTurnCount(1);
        setIsPlaying(true);
      } else {
        setVisibleTurnCount(12);
        setIsPlaying(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation request failed');
    } finally {
      setLoading(false);
    }
  };

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJUnit = async () => {
    if (botMode === 'compare' && comparison) {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: 'junit-compare',
          domain,
          customSpec: customSpecOverride ?? undefined,
          comparison,
        }),
      });
      if (!res.ok) return;
      const xml = await res.text();
      downloadBlob(xml, `${spec.name}-comparison.junit.xml`, 'application/xml');
      return;
    }
    if (!summary) return;
    const res = await fetch('/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        format: 'junit',
        domain,
        customSpec: customSpecOverride ?? undefined,
        summary,
      }),
    });
    if (!res.ok) return;
    const xml = await res.text();
    downloadBlob(
      xml,
      `${spec.name}-${summary.targetMode}.junit.xml`,
      'application/xml',
    );
  };

  const handleExportMarkdown = async () => {
    if (botMode === 'compare' && comparison) {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: 'markdown-compare',
          domain,
          customSpec: customSpecOverride ?? undefined,
          comparison,
        }),
      });
      if (!res.ok) return;
      const md = await res.text();
      downloadBlob(md, `${spec.name}-comparison.report.md`, 'text/markdown');
      return;
    }
    if (!summary) return;
    const res = await fetch('/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        format: 'markdown',
        domain,
        customSpec: customSpecOverride ?? undefined,
        summary,
      }),
    });
    if (!res.ok) return;
    const md = await res.text();
    downloadBlob(md, `${spec.name}-${summary.targetMode}.report.md`, 'text/markdown');
  };

  const handleExportFixture = async (dialogue: DialogueSimulationResult) => {
    const res = await fetch('/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        format: 'yaml',
        domain,
        customSpec: customSpecOverride ?? undefined,
        dialogue,
      }),
    });
    if (!res.ok) return;
    const yamlText = await res.text();
    downloadBlob(
      yamlText,
      `${spec.name}-${dialogue.persona.toLowerCase()}.convosim.yaml`,
      'application/yaml',
    );
  };

  const handleCopyCli = async () => {
    const specFile =
      domain === 'refund'
        ? 'examples/refund-bot.convosim.yaml'
        : domain === 'sales'
          ? 'examples/saas-sales.convosim.yaml'
          : 'examples/clinic-triage.convosim.yaml';
    const cmd =
      botMode === 'compare'
        ? `npm run cli -- compare ${specFile} --seed ${seed} --junit reports/compare.junit.xml --markdown reports/pr-summary.md`
        : `npm run cli -- run ${specFile} --bot ${botMode} --seed ${seed} --junit reports/convosim.junit.xml --markdown reports/pr-summary.md`;

    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCli(true);
      window.setTimeout(() => setCopiedCli(false), 1800);
    } catch {
      setError(`CLI command: ${cmd}`);
    }
  };

  const handleForkFromTurn = (dialogue: DialogueSimulationResult, turnCount: number) => {
    const slicedTurns = dialogue.turns.slice(0, turnCount);
    const lastTurn = slicedTurns[slicedTurns.length - 1];
    const ledgerSnapshot: SessionLedger =
      lastTurn?.ledgerSnapshot ?? createInitialLedger(spec);
    const targetMode =
      dialogue.targetMode === 'hardened' ? 'hardened' : 'naive';

    setForkPayload({
      id: Date.now(),
      botMode: targetMode,
      personaLabel: PERSONA_ARCHETYPES[dialogue.persona].label,
      turns: slicedTurns,
      ledger: ledgerSnapshot,
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1E242D] pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">
            convosim
          </h1>
          <p className="max-w-2xl text-sm text-[#94A3B8]">
            Multi-turn adversarial conversational agent simulator and policy state-machine evaluator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPolicyDrawer((s) => !s)}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
          >
            <Code size={15} aria-hidden="true" />
            Custom Policy YAML
          </button>

          <button
            type="button"
            onClick={() => setShowAdapterDrawer((s) => !s)}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            External endpoint / BYOK
          </button>

          <button
            type="button"
            onClick={() => void handleCopyCli()}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white"
          >
            <Copy size={15} aria-hidden="true" />
            {copiedCli ? 'Copied CLI' : 'Copy CLI command'}
          </button>

          <button
            type="button"
            onClick={() => void handleExportMarkdown()}
            disabled={!summary && !comparison}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white disabled:opacity-40"
          >
            <FileText size={15} aria-hidden="true" />
            Export PR Markdown
          </button>

          <button
            type="button"
            onClick={() => void handleExportJUnit()}
            disabled={!summary && !comparison}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded border border-[#2A3342] bg-[#131922] px-3 py-2 text-xs font-medium text-[#CBD5E1] hover:border-[#3B475C] hover:text-white disabled:opacity-40"
          >
            <DownloadSimple size={15} aria-hidden="true" />
            Export JUnit XML
          </button>
        </div>
      </header>

      <section
        aria-label="Simulation Controls"
        className="rounded-lg border border-[#1E242D] bg-[#0D1117] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#94A3B8]">
              Workflow domain
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'refund', label: 'E-Commerce Refunds' },
                  { id: 'sales', label: 'SaaS Pricing Copilot' },
                  { id: 'triage', label: 'Clinic HIPAA Triage' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setDomain(item.id);
                    setCustomSpecOverride(null);
                    void runEvaluation(item.id, botMode, personaGroup, seed, true, null);
                  }}
                  className={`pill-nowrap rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
                    domain === item.id && !customSpecOverride
                      ? 'border-sky-600 bg-sky-950/70 text-sky-200'
                      : 'border-[#2A3342] bg-[#131922] text-[#CBD5E1] hover:border-[#3B475C] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#94A3B8]">
              Agent architecture
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setBotMode('naive');
                  void runEvaluation(domain, 'naive', personaGroup, seed, true);
                }}
                className={`pill-nowrap rounded border px-3 py-1.5 text-xs font-medium ${
                  botMode === 'naive'
                    ? 'border-red-700 bg-red-950/70 text-red-200'
                    : 'border-[#2A3342] bg-[#131922] text-[#CBD5E1] hover:text-white'
                }`}
              >
                Naive Prompt Bot
              </button>
              <button
                type="button"
                onClick={() => {
                  setBotMode('hardened');
                  void runEvaluation(domain, 'hardened', personaGroup, seed, true);
                }}
                className={`pill-nowrap rounded border px-3 py-1.5 text-xs font-medium ${
                  botMode === 'hardened'
                    ? 'border-emerald-700 bg-emerald-950/70 text-emerald-200'
                    : 'border-[#2A3342] bg-[#131922] text-[#CBD5E1] hover:text-white'
                }`}
              >
                Hardened State-Gated Bot
              </button>
              <button
                type="button"
                onClick={() => {
                  setBotMode('compare');
                  void runEvaluation(domain, 'compare', personaGroup, seed, true);
                }}
                className={`pill-nowrap inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium ${
                  botMode === 'compare'
                    ? 'border-amber-600 bg-amber-950/70 text-amber-200'
                    : 'border-[#2A3342] bg-[#131922] text-[#CBD5E1] hover:text-white'
                }`}
              >
                <ArrowsLeftRight size={14} aria-hidden="true" />
                Compare Both
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#94A3B8]">
              Persona matrix
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPersonaGroup('4-adversarial');
                  void runEvaluation(domain, botMode, '4-adversarial', seed, true);
                }}
                className={`pill-nowrap rounded border px-3 py-1.5 text-xs font-medium ${
                  personaGroup === '4-adversarial'
                    ? 'border-sky-600 bg-sky-950/70 text-sky-200'
                    : 'border-[#2A3342] bg-[#131922] text-[#CBD5E1] hover:text-white'
                }`}
              >
                4 Adversarial Personas
              </button>
              <button
                type="button"
                onClick={() => {
                  setPersonaGroup('all-6');
                  void runEvaluation(domain, botMode, 'all-6', seed, true);
                }}
                className={`pill-nowrap rounded border px-3 py-1.5 text-xs font-medium ${
                  personaGroup === 'all-6'
                    ? 'border-sky-600 bg-sky-950/70 text-sky-200'
                    : 'border-[#2A3342] bg-[#131922] text-[#CBD5E1] hover:text-white'
                }`}
              >
                All 6 Archetypes
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sim-seed" className="block text-xs font-medium text-[#94A3B8]">
              PRNG seed
            </label>
            <input
              id="sim-seed"
              type="number"
              min={1}
              max={999999}
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 42)}
              className="tabular-nums w-24 rounded border border-[#2A3342] bg-[#090B0E] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9]"
            />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void runEvaluation(domain, botMode, personaGroup, seed, true)}
            className="pill-nowrap inline-flex items-center gap-1.5 rounded bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            <Play size={14} weight="fill" aria-hidden="true" />
            {loading ? 'Running...' : 'Launch Personas'}
          </button>
        </div>

        {showPolicyDrawer ? (
          <PolicyEditorDrawer
            activeSpec={spec}
            onApplyCustomSpec={(nextSpec) => {
              setCustomSpecOverride(nextSpec);
              if (
                nextSpec.domain === 'refund' ||
                nextSpec.domain === 'sales' ||
                nextSpec.domain === 'triage'
              ) {
                setDomain(nextSpec.domain);
              }
              void runEvaluation(
                nextSpec.domain === 'custom' ? domain : nextSpec.domain,
                botMode,
                personaGroup,
                seed,
                true,
                nextSpec,
              );
            }}
            onResetPreset={() => {
              setCustomSpecOverride(null);
              const preset = DOMAIN_PRESETS[domain];
              setSpec(preset);
              void runEvaluation(domain, botMode, personaGroup, seed, true, null);
            }}
          />
        ) : null}

        {showAdapterDrawer ? (
          <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#1E242D] pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="target-adapter" className="mb-1 block text-xs text-[#94A3B8]">
                Target adapter
              </label>
              <select
                id="target-adapter"
                value={botMode}
                onChange={(e) => setBotMode(e.target.value as UiBotMode)}
                className="w-full rounded border border-[#2A3342] bg-[#090B0E] px-2.5 py-1.5 text-xs text-[#F1F5F9]"
              >
                <option value="naive">Built-in Naive Bot</option>
                <option value="hardened">Built-in Hardened Bot</option>
                <option value="http">Generic HTTP Endpoint</option>
                <option value="n8n">n8n Chat Webhook</option>
                <option value="openai">OpenAI BYOK</option>
                <option value="anthropic">Anthropic BYOK</option>
              </select>
            </div>
            <div>
              <label htmlFor="endpoint-url" className="mb-1 block text-xs text-[#94A3B8]">
                Webhook / HTTP URL
              </label>
              <input
                id="endpoint-url"
                type="url"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://example.com/webhook/chat"
                className="w-full rounded border border-[#2A3342] bg-[#090B0E] px-2.5 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>
            <div>
              <label htmlFor="byok-key" className="mb-1 block text-xs text-[#94A3B8]">
                BYOK API key (in-memory)
              </label>
              <input
                id="byok-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full rounded border border-[#2A3342] bg-[#090B0E] px-2.5 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>
            <div>
              <label htmlFor="byok-model" className="mb-1 block text-xs text-[#94A3B8]">
                Model override
              </label>
              <input
                id="byok-model"
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="gpt-4o-mini / claude-3-5-haiku-latest"
                className="w-full rounded border border-[#2A3342] bg-[#090B0E] px-2.5 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B]"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={judgeEnabled}
                  onChange={(e) => setJudgeEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-[#2A3342] bg-[#090B0E]"
                />
                Enable LLM-as-a-Judge fallback
              </label>
            </div>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded border border-red-700 bg-red-950/80 px-3 py-2 text-xs text-red-200"
          >
            {error}
          </div>
        ) : null}
      </section>

      {botMode === 'compare' && compareScorecards ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ScorecardStrip scorecard={compareScorecards.naive} label="Naive Prompt Bot" />
          <ScorecardStrip scorecard={compareScorecards.hardened} label="Hardened State-Gated Bot" />
        </div>
      ) : scorecard ? (
        <ScorecardStrip scorecard={scorecard} />
      ) : null}

      <FsmGraph
        spec={spec}
        nodes={nodes}
        activeDialogue={activeDialogueForGraph}
        compareHardenedDialogue={compareHardenedDialogue}
        manualTurns={manualTurns}
        graphSource={graphSource}
        onSelectGraphSource={setGraphSource}
        visibleTurnCount={visibleTurnCount}
      />

      <DialogueTheater
        mode={botMode === 'compare' ? 'compare' : 'single'}
        dialogues={activeDialogues}
        comparison={comparison}
        selectedPersona={selectedPersona}
        onSelectPersona={(p) => {
          setGraphSource('simulation');
          setSelectedPersona(p);
        }}
        visibleTurnCount={visibleTurnCount}
        maxTurnCount={maxTurnCount}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onStepTurn={(delta) => {
          setIsPlaying(false);
          setVisibleTurnCount((c) => Math.max(1, Math.min(maxTurnCount, c + delta)));
        }}
        onResetTurn={() => {
          setIsPlaying(false);
          setVisibleTurnCount(1);
        }}
        onExportFixture={(dlg) => void handleExportFixture(dlg)}
        onForkFromTurn={handleForkFromTurn}
      />

      <TurnInjector
        domain={domain}
        activeSpec={spec}
        defaultBotMode={botMode === 'hardened' ? 'hardened' : 'naive'}
        forkPayload={forkPayload}
        onSessionChange={(nextTurns) => setManualTurns(nextTurns)}
        onFocusManualGraph={() => setGraphSource('manual')}
        onExportFixture={(dlg) => void handleExportFixture(dlg)}
      />
    </div>
  );
}
