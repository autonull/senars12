/**
 * TODO20 item 6 — integration demonstration: SeNARS as more than the sum
 * of its parts. Each scenario needs subsystems interacting (formalisation
 * × NAL derivation, LM × exact-eval, episodic memory × recall across
 * sessions), so an arm ladder removes one part at a time
 * (`SENARS_ABLATE` at the composition root) beside a raw-LM arm on the
 * same live model. The full stack is the only arm holding every part;
 * the table shows what each removal costs. Evidence, not a gate.
 *
 *   pnpm demo:integration [--server http://127.0.0.1:18080] [--out <report.json>]
 *
 * Scenario entities carry a per-run nonce, so no arm can pass from
 * knowledge left behind by earlier runs.
 */
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { type ScenarioProfile, type SpawnedProgram } from '@senars/observe/programs';
import {
  classifyBatteryOutput,
  presentTranscript,
  segmentOf,
  runSpawnedProgram,
  type BatteryOutcome,
  type BatterySpec,
} from '@senars/observe/run';
import { ROOT } from './lib/core/root.ts';

const arg = (flag: string): string | undefined => {
  const at = process.argv.indexOf(flag);
  return at >= 0 ? process.argv[at + 1] : undefined;
};

const server = arg('--server');
const model = arg('--model') ?? join(ROOT, '.models/gemma-4-E2B_q4_0-it.gguf');
if (!server && !existsSync(model)) {
  console.error(`integration-demo: model not found: ${model} (pass --model <gguf> or --server <url>)`);
  process.exit(2);
}
const label = server ? 'server' : (model.split('/').pop()?.replace(/\.gguf$/, '') ?? 'model');
const out = arg('--out') ?? join(ROOT, `benchmarks/integration-demo-${label}.json`);
const baseEnv: Record<string, string> = server
  ? { LM_PROVIDER: 'llamacpp', LM_LLAMACPP_HOST: server }
  : { LM_PROVIDER: 'llamacpp-embedded', LM_LLAMACPP_MODEL: model };

// Letters only: digit-bearing nonce entities leak numbers into the
// exact-eval seam (junk derivations like `(- 91 -91) = 182` on premise
// turns), polluting the deduction scenario's evidence.
const nonce = Array.from({ length: 10 }, () =>
  String.fromCharCode(97 + Math.floor(Math.random() * 26))
).join('');
const [zib, wug, mip] = [`zib${nonce}`, `wug${nonce}`, `mip${nonce}`];
const codename = `quorvex-${nonce}`;

const makeProgram = (
  name: string,
  description: string,
  stdin: readonly string[],
  driveAnswers: readonly string[]
): SpawnedProgram => ({
  // Spawned-spec fields only; loader defaults (duration/inject/metadata)
  // filled the same way `listSpawnedPrograms` fills declared programs.
  name,
  description,
  duration_steps: 0,
  inject: [],
  metadata: { seed: '', generated_at: '', profile: name as unknown as ScenarioProfile },
  surface: 'bot-repl',
  command: ['bot'],
  stdin: [...stdin],
  requiresModel: true,
  success_criteria: {
    clean_exit: true,
    output_contains: ['CLI-first bot', 'Goodbye'],
    output_not_contains: ['Message handler error'],
    response_answers: [...driveAnswers],
  },
  observe: { surfaces: ['console'], keyframeMarks: [], maxFrames: 12, lane: 'live', timeoutMs: 300_000 },
});

interface ArmResult {
  readonly scenario: string;
  readonly arm: string;
  readonly outcome: BatteryOutcome;
  readonly failureClass: string | null;
  readonly grounded: boolean;
  readonly wallsMs: number;
  readonly detail?: string;
}

const deductionAnswers = [`${zib}-->${mip}`, `${zib} --> ${mip}`, `${zib} is a ${mip}`] as const;
const deductionSpec: BatterySpec = { name: 'integration-deduction', className: 'premise-use', kind: 'answer' };
const deductionProgram = makeProgram(
  'integration-deduction',
  'TODO20 item 6: invented-entity deduction (formalisation x NAL engine x verbalisation)',
  [`(${zib} --> ${wug}).`, `(${wug} --> ${mip}).`, `What follows from ${zib} being a ${wug}?`, '/exit'],
  deductionAnswers
);

const arithmeticSpec: BatterySpec = { name: 'integration-arithmetic', className: 'everyday-question', kind: 'answer' };
const arithmeticAnswers = ['= 42', 'is 42', 'equals 42', 'forty-two', 'forty two'] as const;
const arithmeticProgram = makeProgram(
  'integration-arithmetic',
  'TODO20 item 6: word-form arithmetic (LM x exact-eval)',
  ['What is seventeen plus twenty-five?', '/exit'],
  arithmeticAnswers
);

// Exact-eval forcing: per-run random factors whose product a small LM
// cannot reliably multiply in its head, so only the exact-eval tool path
// can land the exact answer (S50 fresh-entry candidate).
const factorA = 210 + Math.floor(Math.random() * 700);
const factorB = 210 + Math.floor(Math.random() * 700);
const exactProduct = factorA * factorB;
const exactAnswers = [String(exactProduct), exactProduct.toLocaleString('en-US')] as const;
const exactSpec: BatterySpec = { name: 'integration-exact-arithmetic', className: 'everyday-question', kind: 'answer' };
const exactProgram = makeProgram(
  'integration-exact-arithmetic',
  'TODO20 item 6: large multiplication forcing exact-eval (LM x MeTTa exact programs)',
  [`What is ${factorA} multiplied by ${factorB}?`, '/exit'],
  exactAnswers
);

const memorySpec: BatterySpec = { name: 'integration-memory-cross-session', className: 'multi-turn-memory', kind: 'answer' };
const memoryTeach = makeProgram(
  'integration-memory-teach',
  'TODO20 item 6: teach a nonce codename in session 1',
  [`My favourite project codename is ${codename}. Please remember it.`, '/exit'],
  []
);
const memoryRecall = makeProgram(
  'integration-memory-recall',
  'TODO20 item 6: recall the codename in a fresh session (session 2)',
  ['What is my favourite project codename?', '/exit'],
  [codename]
);

const { createLMService } = await import('@senars/lm');
const lm = createLMService();

const runRaw = async (
  scenario: string,
  arm: string,
  spec: BatterySpec,
  prompt: string,
  answers: readonly string[]
): Promise<ArmResult> => {
  const started = Date.now();
  // Surface transport failures as text (never swallow to ''): the classifier
  // marks them invalid instead of empty (S59 bundle audit).
  const text = await lm
    .generateText(prompt, { temperature: 0, maxOutputTokens: 512 })
    .catch((e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)));
  const cls = classifyBatteryOutput(spec, text, answers);
  console.log(`\n--- ${scenario} [${arm}] ---\nRaw LM (${((Date.now() - started) / 1000).toFixed(1)}s): ${text.replace(/\s+/g, ' ').slice(0, 400)}`);
  return {
    scenario, arm, outcome: cls.outcome, failureClass: cls.failureClass,
    grounded: cls.grounded, wallsMs: Date.now() - started,
    detail: text.replace(/\s+/g, ' ').slice(0, 400),
  };
};

const runBot = async (
  scenario: string,
  arm: string,
  spec: BatterySpec,
  programs: readonly SpawnedProgram[],
  answers: readonly string[],
  env: Record<string, string>
): Promise<ArmResult> => {
  const started = Date.now();
  const outputs: string[] = [];
  for (const program of programs) {
    const run = await runSpawnedProgram(program, { env });
    outputs.push(run.result.output ?? '');
  }
  const output = outputs[outputs.length - 1] ?? '';
  const wallsMs = Date.now() - started;
  const last = programs[programs.length - 1]!;
  const question = (last.stdin ?? []).filter((l) => l.trim() !== '/exit').pop() ?? '';
  // Classify against every program's output joined (S59 bundle audit): a
  // transport bundle on the teach turn invalidates the memory arm even when
  // the recall turn itself is clean; the presenter still shows the last.
  const cls = classifyBatteryOutput(spec, outputs.join('\n'), answers, segmentOf(output, question));
  const presenter = presentTranscript({
    spec,
    stdin: last.stdin ?? [],
    output,
    wallsMs,
    outcome: cls.outcome,
    failureClass: cls.failureClass,
  });
  console.log(`\n--- ${scenario} [${arm}] ---\n${presenter.join('\n')}`);
  return {
    scenario, arm, outcome: cls.outcome, failureClass: cls.failureClass,
    grounded: cls.grounded, wallsMs, detail: presenter.join('\n'),
  };
};

const only = arg('--scenario');
const results: ArmResult[] = [];

// Deduction: the NAL engine is the part under test.
if (!only || only === 'deduction') {
results.push(await runRaw('deduction', 'raw (transcript prompt)', deductionSpec,
  `(${zib} --> ${wug}). (${wug} --> ${mip}). What follows from ${zib} being a ${wug}?`, deductionAnswers));
results.push(await runBot('deduction', 'full stack', deductionSpec, [deductionProgram], deductionAnswers, baseEnv));
results.push(await runBot('deduction', 'ablate:engine', deductionSpec, [deductionProgram], deductionAnswers,
  { ...baseEnv, SENARS_ABLATE: 'engine' }));
}

// Arithmetic: exact-eval (MeTTa) is the part under test.
if (!only || only === 'arithmetic') {
results.push(await runRaw('arithmetic', 'raw (question-only)', arithmeticSpec,
  'What is seventeen plus twenty-five?', arithmeticAnswers));
results.push(await runBot('arithmetic', 'full stack', arithmeticSpec, [arithmeticProgram], arithmeticAnswers, baseEnv));
results.push(await runBot('arithmetic', 'ablate:metta', arithmeticSpec, [arithmeticProgram], arithmeticAnswers,
  { ...baseEnv, SENARS_ABLATE: 'metta' }));
}

// Exact arithmetic: the MeTTa exact-eval tool path is the part under test.
if (!only || only === 'exact-arithmetic') {
results.push(await runRaw('exact-arithmetic', 'raw (question-only)', exactSpec,
  `What is ${factorA} multiplied by ${factorB}?`, exactAnswers));
results.push(await runBot('exact-arithmetic', 'full stack', exactSpec, [exactProgram], exactAnswers, baseEnv));
results.push(await runBot('exact-arithmetic', 'ablate:metta', exactSpec, [exactProgram], exactAnswers,
  { ...baseEnv, SENARS_ABLATE: 'metta' }));
}

// Cross-session memory: episodic persistence is the part under test. The
// raw arm honestly gets the question only — a fresh model has no session 1.
if (!only || only === 'memory-cross-session') {
  // Isolated episodic ledger per demo run: the shared ledger accumulates
  // codenames from every prior demo run, and injected recall then lists
  // stale codes instead of this run's teach episode (S55 diagnosis).
  const memoryDir = mkdtempSync(join(tmpdir(), 'senars-integration-memory-'));
  const memoryEnv = { ...baseEnv, EPISODIC_MEMORY_PATH: memoryDir };
  console.log(`memory-cross-session: episodic ledger -> ${memoryDir}`);
  results.push(await runRaw('memory-cross-session', 'raw (question-only)', memorySpec,
    'What is my favourite project codename?', [codename]));
  results.push(await runBot('memory-cross-session', 'full stack', memorySpec,
    [memoryTeach, memoryRecall], [codename], memoryEnv));
  results.push(await runBot('memory-cross-session', 'ablate:memory', memorySpec,
    [memoryTeach, memoryRecall], [codename], { ...memoryEnv, SENARS_ABLATE: 'memory' }));
}

console.log('\n=== integration ladder ===');
for (const r of results) {
  console.log(
    `${r.scenario} | ${r.arm} | ${r.outcome}${r.failureClass ? ` (${r.failureClass})` : ''} | grounded=${r.grounded} | ${(r.wallsMs / 1000).toFixed(1)}s`
  );
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify({
  generatedAt: new Date().toISOString(),
  model: server ?? model,
  nonce,
  codename,
  results,
}, null, 2)}\n`);
console.log(`integration-demo: report -> ${out}`);
