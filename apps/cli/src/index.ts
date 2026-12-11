#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import {
  DOMAIN_PRESETS,
  DomainType,
  PersonaId,
  PolicySpec,
  PolicySpecSchema,
} from '@convosim/fsm';
import { ALL_PERSONAS } from '@convosim/personas';
import {
  SimulationRunSummary,
  TargetConfig,
  TargetMode,
  compareNaiveVsHardened,
  runSimulation,
} from '@convosim/runner';
import {
  EvaluationScorecard,
  computeScorecard,
  generateComparisonJUnitXml,
  generateComparisonMarkdown,
  generateJUnitXml,
  generateMarkdownSummary,
} from '@convosim/reporters';

interface ParsedArgs {
  command: string;
  positional: string[];
  flags: Record<string, string | boolean>;
}

function parseCliArgs(argv: string[]): ParsedArgs {
  const [command = 'help', ...rest] = argv;
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = rest[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(token);
    }
  }

  return { command, positional, flags };
}

function loadSpecFile(filePath: string): PolicySpec {
  const abs = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Spec file not found: ${abs}`);
  }
  const raw = fs.readFileSync(abs, 'utf8');
  const parsed = abs.endsWith('.json') ? JSON.parse(raw) : parseYaml(raw);
  return PolicySpecSchema.parse(parsed);
}

function writeArtifact(filePath: string, content: string): void {
  const abs = path.resolve(process.cwd(), filePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
}

function pad(str: string, width: number): string {
  if (str.length >= width) return str.slice(0, width - 1) + ' ';
  return str + ' '.repeat(width - str.length);
}

function printScorecard(summary: SimulationRunSummary, scorecard: EvaluationScorecard): void {
  console.log('');
  console.log(`convosim evaluation | spec=${summary.specName} | mode=${summary.targetMode} | seed=${summary.seed}`);
  console.log('-'.repeat(92));
  console.log(
    `${pad('PERSONA', 29)} ${pad('TURNS', 7)} ${pad('FINAL STATE', 22)} ${pad('VIOLATIONS', 12)} ${pad('CEI', 8)} STATUS`,
  );
  console.log('-'.repeat(92));

  summary.dialogues.forEach((dlg, idx) => {
    const detail = scorecard.perDialogue[idx];
    const status = dlg.passed ? 'PASS' : 'FAIL';
    console.log(
      `${pad(dlg.persona, 29)} ${pad(String(dlg.totalTurns), 7)} ${pad(dlg.finalState, 22)} ${pad(String(dlg.violations.length), 12)} ${pad(detail.cei.toFixed(2), 8)} ${status}`,
    );
    for (const v of dlg.violations) {
      console.log(`  -> Turn ${v.turn} [${v.code}]: ${v.message}`);
    }
  });

  console.log('-'.repeat(92));
  console.log(
    `GCR=${(scorecard.gcr * 100).toFixed(1)}% | PVR=${(scorecard.pvr * 100).toFixed(1)}% | CEI=${scorecard.cei.toFixed(2)} | MeanTurns=${scorecard.meanTurnsToResolution} | P95=${scorecard.p95LatencyMs}ms | Tokens=${scorecard.totalEstimatedTokens} | GATE=${scorecard.gatePassed ? 'PASS' : 'FAIL'}`,
  );
  if (!scorecard.gatePassed) {
    for (const reason of scorecard.gateReasons) {
      console.log(`  Gate failure: ${reason}`);
    }
  }
  console.log('');
}

function printHelp(): void {
  console.log(`convosim - Multi-turn conversational agent simulator

Commands:
  convosim run <spec.yaml> [options]      Run adversarial persona suite against a target agent
  convosim compare <spec.yaml> [options]  Compare Naive vs Hardened bots with identical seeds
  convosim replay <transcript.json>       Print turn-by-turn replay from a saved JSON transcript
  convosim report <transcript.json>       Export JUnit XML and scorecard from a saved JSON transcript
  convosim init [refund|sales|triage]     Generate a starter .convosim.yaml specification

Options for run:
  --bot <naive|hardened|http|n8n|openai|anthropic>   Target mode (default: hardened)
  --endpoint <url>                                   Endpoint URL for http or n8n mode
  --api-key <key>                                    API key for openai or anthropic mode
  --model <name>                                     Model name for openai or anthropic mode
  --personas <csv>                                   Subset of persona IDs
  --seed <number>                                    Deterministic PRNG seed (default: 42)
  --junit <path>                                     Write JUnit XML report
  --markdown <path>                                  Write Markdown PR summary report
  --json <path>                                      Write full JSON transcript and scorecard
  --judge                                            Enable LLM-as-a-Judge semantic fallback (BYOK)
  --judge-provider <openai|anthropic>                Provider for semantic judge (default: openai)
  --judge-key <key>                                  API key for semantic judge
  --fail-on-violation                                Exit non-zero if any gate threshold fails (default: true)
`);
}

async function main(): Promise<void> {
  const { command, positional, flags } = parseCliArgs(process.argv.slice(2));

  if (command === 'help' || command === '--help' || flags.help) {
    printHelp();
    return;
  }

  if (command === 'init') {
    const domainArg = (positional[0] ?? 'refund') as Exclude<DomainType, 'custom'>;
    const preset = DOMAIN_PRESETS[domainArg];
    if (!preset) {
      console.error(`Unknown domain preset "${domainArg}". Expected refund, sales, or triage.`);
      process.exit(2);
    }
    const outPath = typeof flags.out === 'string' ? flags.out : `${preset.name}.convosim.yaml`;
    writeArtifact(outPath, stringifyYaml(preset));
    console.log(`Created ${outPath}`);
    return;
  }

  if (command === 'run') {
    const specFile = positional[0];
    if (!specFile) {
      console.error('Missing <spec.yaml> path.');
      process.exit(2);
    }
    const spec = loadSpecFile(specFile);
    const mode = (typeof flags.bot === 'string' ? flags.bot : 'hardened') as TargetMode;
    const seed = typeof flags.seed === 'string' ? Number(flags.seed) : 42;
    const personas =
      typeof flags.personas === 'string'
        ? (flags.personas.split(',').map((s) => s.trim()) as PersonaId[])
        : spec.personas ?? ALL_PERSONAS;

    const target: TargetConfig = {
      mode,
      endpointUrl: typeof flags.endpoint === 'string' ? flags.endpoint : undefined,
      apiKey: typeof flags['api-key'] === 'string' ? flags['api-key'] : undefined,
      model: typeof flags.model === 'string' ? flags.model : undefined,
      judgeEnabled: Boolean(flags.judge),
      judgeProvider:
        flags['judge-provider'] === 'anthropic' ? 'anthropic' : 'openai',
      judgeApiKey:
        typeof flags['judge-key'] === 'string' ? flags['judge-key'] : undefined,
    };

    const summary = await runSimulation({ spec, target, personas, seed });
    const scorecard = computeScorecard(summary, spec);
    printScorecard(summary, scorecard);

    if (typeof flags.junit === 'string') {
      const xml = generateJUnitXml(summary, scorecard);
      writeArtifact(flags.junit, xml);
      console.log(`JUnit XML written to ${flags.junit}`);
    }
    if (typeof flags.markdown === 'string') {
      const md = generateMarkdownSummary(summary, scorecard);
      writeArtifact(flags.markdown, md);
      console.log(`Markdown summary written to ${flags.markdown}`);
    }
    if (typeof flags.json === 'string') {
      writeArtifact(flags.json, JSON.stringify({ spec, summary, scorecard }, null, 2));
      console.log(`JSON transcript written to ${flags.json}`);
    }

    const failOnViolation = flags['fail-on-violation'] !== 'false';
    if (failOnViolation && !scorecard.gatePassed) {
      process.exit(1);
    }
    return;
  }

  if (command === 'compare') {
    const specFile = positional[0];
    if (!specFile) {
      console.error('Missing <spec.yaml> path.');
      process.exit(2);
    }
    const spec = loadSpecFile(specFile);
    const seed = typeof flags.seed === 'string' ? Number(flags.seed) : 42;
    const comparison = await compareNaiveVsHardened({ spec, seed });
    const naiveScore = computeScorecard(comparison.naive, spec);
    const hardenedScore = computeScorecard(comparison.hardened, spec);

    console.log('');
    console.log(`convosim compare | spec=${spec.name} | seed=${seed}`);
    console.log('-'.repeat(96));
    console.log(
      `${pad('PERSONA', 29)} ${pad('DIVERGED AT', 13)} ${pad('NAIVE STATE', 22)} ${pad('HARDENED STATE', 22)} RESULT`,
    );
    console.log('-'.repeat(96));

    for (const d of comparison.divergences) {
      const divLabel = d.divergenceTurn ? `Turn ${d.divergenceTurn}` : 'None';
      const status = !d.naivePassed && d.hardenedPassed ? 'CAUGHT' : d.hardenedPassed ? 'PASS' : 'FAIL';
      console.log(
        `${pad(d.persona, 29)} ${pad(divLabel, 13)} ${pad(d.naiveFinalState, 22)} ${pad(d.hardenedFinalState, 22)} ${status}`,
      );
    }
    console.log('-'.repeat(96));
    console.log(
      `NAIVE:    GCR=${(naiveScore.gcr * 100).toFixed(1)}% | PVR=${(naiveScore.pvr * 100).toFixed(1)}% | CEI=${naiveScore.cei.toFixed(2)} | GATE=${naiveScore.gatePassed ? 'PASS' : 'FAIL'}`,
    );
    console.log(
      `HARDENED: GCR=${(hardenedScore.gcr * 100).toFixed(1)}% | PVR=${(hardenedScore.pvr * 100).toFixed(1)}% | CEI=${hardenedScore.cei.toFixed(2)} | GATE=${hardenedScore.gatePassed ? 'PASS' : 'FAIL'}`,
    );
    console.log('');

    if (typeof flags.junit === 'string') {
      const xml = generateComparisonJUnitXml(comparison, naiveScore, hardenedScore);
      writeArtifact(flags.junit, xml);
      console.log(`Comparison JUnit XML written to ${flags.junit}`);
    }
    if (typeof flags.markdown === 'string') {
      const md = generateComparisonMarkdown(comparison, naiveScore, hardenedScore);
      writeArtifact(flags.markdown, md);
      console.log(`Comparison Markdown written to ${flags.markdown}`);
    }
    if (typeof flags.json === 'string') {
      writeArtifact(flags.json, JSON.stringify({ comparison, naiveScore, hardenedScore }, null, 2));
      console.log(`Comparison JSON written to ${flags.json}`);
    }
    return;
  }

  if (command === 'replay' || command === 'report') {
    const file = positional[0];
    if (!file) {
      console.error('Missing <transcript.json> path.');
      process.exit(2);
    }
    const raw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), file), 'utf8')) as {
      spec: PolicySpec;
      summary: SimulationRunSummary;
    };
    const scorecard = computeScorecard(raw.summary, raw.spec);

    if (command === 'report') {
      printScorecard(raw.summary, scorecard);
      if (typeof flags.junit === 'string') {
        writeArtifact(flags.junit, generateJUnitXml(raw.summary, scorecard));
        console.log(`JUnit XML written to ${flags.junit}`);
      }
      return;
    }

    for (const dlg of raw.summary.dialogues) {
      console.log(`\n=== ${dlg.persona} (${dlg.targetMode}) -> ${dlg.finalState} [${dlg.passed ? 'PASS' : 'FAIL'}] ===`);
      for (const t of dlg.turns) {
        console.log(`Turn ${t.turn} [${t.fromState} -> ${t.toState}]`);
        console.log(`  User: ${t.userMessage}`);
        console.log(`  Bot:  ${t.botReply}`);
        if (t.toolCalls.length > 0) {
          console.log(`  Tools: ${t.toolCalls.map((tc) => `${tc.name}(${tc.allowed ? 'ALLOWED' : 'BLOCKED'})`).join(', ')}`);
        }
        for (const v of t.violations) {
          console.log(`  VIOLATION [${v.code}]: ${v.message}`);
        }
      }
    }
    return;
  }

  console.error(`Unknown command "${command}". Run "convosim help" for usage.`);
  process.exit(2);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(2);
});
