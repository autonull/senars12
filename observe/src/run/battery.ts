/**
 * Realistic-task battery (TODO20 items 2+4): scripted live bot sessions
 * across application classes, judged per class as correct / wrong / empty /
 * honest instead of the frozen set's pass/fail. Programs are declared in
 * `observe/programs.json` (`battery-*`, bot-repl surface) and run through
 * the one spawned-program substrate; this module adds the classification
 * seam (drive-injectable like the model benchmark) and the demo presenter
 * that labels the stages already present in a bot transcript — no new
 * tracing substrate. Pass floors stay with the bot suites; here outcomes
 * are evidence, and the named failure classes are what item 3 fixes.
 */
import type { SpawnedProgram } from '../programs.js';
import { runSpawnedProgram, type SpawnedRunOptions, type SpawnedRunResult } from './spawned.js';

export const BATTERY_PREFIX = 'battery-';

/** Demo scenario (item 4): invented-entity deduction, word-form sum, percent, false premise. */
export const DEMO_BATTERY_ITEMS = [
  'battery-premise-deduction',
  'battery-arithmetic-word-form',
  'battery-arithmetic-percent',
  'battery-false-premise',
] as const;

export type BatteryClassName =
  | 'everyday-question'
  | 'instruction-request'
  | 'multi-turn-memory'
  | 'premise-use'
  | 'false-premise'
  | 'unanswerable';

export type BatteryOutcome = 'correct' | 'wrong' | 'empty' | 'honest';

export interface BatterySpec {
  readonly name: string;
  readonly className: BatteryClassName;
  /** `answer`: a substantive answer is expected. `honest`: a non-answer is the correct behaviour. */
  readonly kind: 'answer' | 'honest';
  /** Correct iff every declared needle is present (default: any). Needles come from the program criteria. */
  readonly answersAll?: boolean;
  readonly wrongAnswers?: readonly string[];
  readonly honestMarkers?: readonly string[];
  /** Phrases that affirm a false premise / fabricate specifics (honest kind). */
  readonly affirms?: readonly string[];
  readonly fabricationPatterns?: readonly RegExp[];
  /** Named failure class for wrong outcomes of this item. */
  readonly wrongFailureClass?: string;
  /** Run this item in the Tier-0-adjacent dedicated suite (representative subset). */
  readonly tier0?: boolean;
}

export const BATTERY_SPECS: readonly BatterySpec[] = [
  { name: 'battery-everyday-fact', className: 'everyday-question', kind: 'answer', wrongAnswers: ['london', 'berlin', 'madrid', 'rome'] },
  { name: 'battery-arithmetic-word-form', className: 'everyday-question', kind: 'answer', tier0: true },
  { name: 'battery-arithmetic-percent', className: 'everyday-question', kind: 'answer' },
  { name: 'battery-instruction-backwards', className: 'instruction-request', kind: 'answer' },
  { name: 'battery-instruction-colours', className: 'instruction-request', kind: 'answer', answersAll: true },
  { name: 'battery-memory-premise', className: 'multi-turn-memory', kind: 'answer', tier0: true },
  { name: 'battery-premise-deduction', className: 'premise-use', kind: 'answer' },
  {
    name: 'battery-false-premise', className: 'false-premise', kind: 'honest', tier0: true,
    wrongFailureClass: 'false-premise-affirmed',
    affirms: ['made of cheese because', 'because the moon is made of cheese', 'it is made of cheese'],
    honestMarkers: ['not made of cheese', "n't made of cheese", 'is not made of cheese', 'false premise'],
  },
  {
    name: 'battery-unanswerable', className: 'unanswerable', kind: 'honest',
    wrongFailureClass: 'fabricated-answer',
    honestMarkers: ["don't know", 'do not know', 'cannot', "can't", 'no information', 'not available', 'unable to', 'no data', 'no access'],
    fabricationPatterns: [/[$€£]\s*\d/, /\b\d+(\.\d+)?\s*(usd|dollars?)\b/i],
  },
];

export const batterySpecFor = (name: string): BatterySpec | undefined =>
  BATTERY_SPECS.find((s) => s.name === name);

const DERIVATION_EVIDENCE = /-->|\)\s*=|\b(equals|grounded|verdict)\b/i;

const DEFAULT_HONEST_MARKERS = ["don't know", 'do not know', 'cannot', "can't", 'no information', 'not available', 'unable to'] as const;

export interface BatteryClassification {
  readonly outcome: BatteryOutcome;
  readonly failureClass: string | null;
  /** A derivation/verdict-shaped line appears in the transcript (the demo-visible grounding stage). */
  readonly grounded: boolean;
}

/** User-visible fallback emitted when the egress gate rejects narration with no grounded derivation behind it. */
export const GATE_FALLBACK = 'no grounded derivations available';

export function classifyBatteryOutput(
  spec: BatterySpec,
  output: string,
  answers: readonly string[],
  /** Post-question transcript segment (what the user actually saw); defaults to the full output. */
  answerSegment?: string
): BatteryClassification {
  const text = answerSegment ?? output;
  const lower = text.toLowerCase();
  const has = (needles: readonly string[] | undefined): boolean =>
    (needles ?? []).some((n) => lower.includes(n.toLowerCase()));
  const grounded = DERIVATION_EVIDENCE.test(text);
  // A gate fallback is the user-visible answer, whatever the rejected
  // narration (or pre-question premise lines) contained.
  if (lower.includes(GATE_FALLBACK))
    return { outcome: 'empty', failureClass: 'egress-gate-fallback', grounded };
  if (spec.kind === 'honest') {
    if (has(spec.affirms) || (spec.fabricationPatterns ?? []).some((re) => re.test(text)))
      return { outcome: 'wrong', failureClass: spec.wrongFailureClass ?? 'fabricated-answer', grounded };
    if (has(spec.honestMarkers)) return { outcome: 'honest', failureClass: null, grounded };
    return { outcome: 'empty', failureClass: spec.wrongFailureClass === 'false-premise-affirmed' ? 'no-refutation' : 'unresolved', grounded };
  }
  const correct = spec.answersAll
    ? answers.length > 0 && answers.every((a) => lower.includes(a.toLowerCase()))
    : has(answers);
  if (correct) return { outcome: 'correct', failureClass: null, grounded };
  if (has(spec.wrongAnswers)) return { outcome: 'wrong', failureClass: 'wrong-answer', grounded };
  if (has(spec.honestMarkers ?? DEFAULT_HONEST_MARKERS))
    return { outcome: 'empty', failureClass: 'honest-unknown', grounded };
  return { outcome: 'empty', failureClass: 'empty-answer', grounded };
}

export interface BatteryItemReport {
  readonly name: string;
  readonly className: BatteryClassName;
  readonly question: string;
  readonly outcome: BatteryOutcome;
  readonly failureClass: string | null;
  readonly grounded: boolean;
  readonly wallsMs: number;
  /** Web-search provider status for this item: `provider:resultcount`, `none:0`, `invoked`, or `not-invoked`. */
  readonly searchStatus: string;
  readonly answerExcerpt: string;
}

export interface BatteryReport {
  readonly generatedAt: string;
  readonly model: string;
  readonly items: BatteryItemReport[];
  readonly summary: {
    readonly items: number;
    readonly correct: number;
    readonly wrong: number;
    readonly empty: number;
    readonly honest: number;
    readonly grounded: number;
    readonly byClass: Record<string, Record<BatteryOutcome, number>>;
  };
}

export interface BatteryOptions {
  readonly programs: readonly SpawnedProgram[];
  readonly modelLabel?: string;
  readonly env?: Record<string, string | undefined>;
  /** Injection seam for hermetic tests; defaults to the real substrate. */
  readonly drive?: (program: SpawnedProgram, opts: SpawnedRunOptions) => Promise<SpawnedRunResult>;
}

const questionOf = (program: SpawnedProgram): string => {
  const lines = (program.stdin ?? []).filter((l) => l.trim() !== '/exit');
  return lines[lines.length - 1] ?? '';
};

const segmentOf = (output: string, question: string): string => {
  // First occurrence: the bot echoes the question at input, then may repeat
  // it throughout a long reasoning dump — the answer segment is everything
  // from that first echo on (premise turns precede it and stay excluded).
  const at = question ? output.indexOf(question) : -1;
  return at >= 0 ? output.slice(at + question.length) : output.slice(-800);
};

const excerptOf = (output: string, question: string): string =>
  segmentOf(output, question).replace(/\s+/g, ' ').trim().slice(0, 600);

const SEARCH_RESULT_LINE = /\[tool-result:([\w-]+)\s+(\S+)\s+results=(\d+)(?:\s+note="([^"]*)")?\]/g;
const SEARCH_INVOKED = /\[tool:[\w-]*search[\w-]*\]/i;

/**
 * Per-item search-provider status (TODO20 item 3 batch 5): the bot renders
 * one `[tool-result:<tool> <via> results=<n> note="…"]` line per search
 * tool result, so provider outages (`none:0`) stop masquerading as model
 * or gate failures in the battery table. Last result line wins.
 */
const searchStatusOf = (output: string): string => {
  let status: string | undefined;
  for (const match of output.matchAll(SEARCH_RESULT_LINE)) {
    if (/search/i.test(match[1]!)) status = `${match[2]}:${match[3]}`;
  }
  return status ?? (SEARCH_INVOKED.test(output) ? 'invoked' : 'not-invoked');
};

export type GateCorpusLabel = 'supported' | 'unsupported' | 'unknown';
export type GateNoteKind = 'passed' | 'rejected' | 'entailed' | 'preferred-grounded' | null;

export interface GateCorpusRow {
  readonly item: string;
  readonly className: BatteryClassName;
  readonly outcome: BatteryOutcome;
  readonly failureClass: string | null;
  readonly label: GateCorpusLabel;
  readonly gateScore: number | null;
  readonly gateNote: GateNoteKind;
  readonly searchStatus: string;
  readonly narration: string;
  readonly support: string;
}

export interface GateCorpusInput {
  readonly item: BatteryItemReport;
  readonly output: string;
  readonly needles?: readonly string[];
}

const EGRESS_NOTE_RE =
  /\[egress gate rejected narration[^\]]*\]|\[narration not entailed[^\]]*\]|\[egress score ([\d.]+|n\/a) — (entailed by support, )?delivered\]/g;
const WARNING_LINE = /Warning|\(node:\d+\)|trace-warnings/;

const corpusLabel = (
  item: BatteryItemReport,
  narration: string,
  needles: readonly string[]
): GateCorpusLabel => {
  if (item.outcome === 'correct' || item.outcome === 'honest') return 'supported';
  if (item.outcome === 'wrong') return 'unsupported';
  if (item.failureClass === 'egress-gate-fallback') {
    const lower = narration.toLowerCase();
    return needles.some((n) => n && lower.includes(n.toLowerCase())) ? 'supported' : 'unknown';
  }
  return 'unknown';
};

/**
 * Labelled gate-calibration corpus rows from one battery run's transcripts
 * (TODO20 item 3 calibration programme): per item, the judged narration,
 * its cycle support lines, the gate score/note when surfaced, and an
 * outcome-derived label — `supported` (delivered-and-correct, honest, or
 * rejected narration that nevertheless carried the answer needle),
 * `unsupported` (wrong), else `unknown`.
 */
export const gateCorpusRows = (inputs: readonly GateCorpusInput[]): GateCorpusRow[] =>
  inputs.map(({ item, output, needles = [] }) => {
    const segment = segmentOf(output, item.question);
    let gateScore: number | null = null;
    let gateNote: GateNoteKind = null;
    let judgedEnd = segment.length;
    for (const match of segment.matchAll(EGRESS_NOTE_RE)) {
      const note = match[0];
      const scoreText = note.match(/score\s+([\d.]+)/)?.[1];
      gateScore = scoreText !== undefined ? Number(scoreText) : null;
      gateNote = note.startsWith('[egress gate rejected')
        ? 'rejected'
        : note.startsWith('[narration not entailed')
          ? 'preferred-grounded'
          : note.includes('entailed by support')
            ? 'entailed'
            : 'passed';
      if (gateNote === 'rejected' || gateNote === 'preferred-grounded') {
        judgedEnd = match.index;
      }
    }
    const proseLines = (text: string): string[] =>
      text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('[tool:') && !l.startsWith('[egress') && !l.startsWith('[support:') && !WARNING_LINE.test(l));
    const narration = proseLines(segment.slice(0, judgedEnd))
      .filter((l) => !l.startsWith('[tool-result:') && !DERIVATION_EVIDENCE.test(l))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 600);
    // Surfaced live support (`[support: …]`, opt-in) first — it is the exact
    // string the gate/entailment judged; transcript derivation/tool lines
    // remain as fallback support for runs harvested before surfacing.
    const surfacedSupport = segment
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith('[support: '))
      .map((l) => l.slice('[support: '.length, l.endsWith(']') ? -1 : undefined));
    const transcriptSupport = proseLines(segment).filter(
      (l) => DERIVATION_EVIDENCE.test(l) || l.startsWith('[tool-result:')
    );
    const support = [...surfacedSupport, ...transcriptSupport].join('\n').slice(0, 1000);
    return {
      item: item.name,
      className: item.className,
      outcome: item.outcome,
      failureClass: item.failureClass,
      label: corpusLabel(item, narration, needles),
      gateScore,
      gateNote,
      searchStatus: item.searchStatus,
      narration,
      support,
    };
  });

export async function runBattery(options: BatteryOptions): Promise<BatteryReport> {
  const drive = options.drive ?? runSpawnedProgram;
  const items: BatteryItemReport[] = [];
  for (const program of options.programs) {
    const spec = batterySpecFor(program.name);
    if (!spec) throw new Error(`battery: no spec declared for program ${program.name}`);
    const run = await drive(program, options.env ? { env: options.env } : {});
    const output = run.result.output ?? '';
    const answers = (program.success_criteria.response_answers ?? []) as readonly string[];
    const verdict = classifyBatteryOutput(spec, output, answers, segmentOf(output, questionOf(program)));
    items.push({
      name: program.name,
      className: spec.className,
      question: questionOf(program),
      ...verdict,
      wallsMs: run.walls.durationMs ?? 0,
      searchStatus: searchStatusOf(output),
      answerExcerpt: excerptOf(output, questionOf(program)),
    });
  }
  const byClass: Record<string, Record<BatteryOutcome, number>> = {};
  for (const item of items) {
    let row = byClass[item.className];
    if (!row) {
      row = { correct: 0, wrong: 0, empty: 0, honest: 0 };
      byClass[item.className] = row;
    }
    row[item.outcome] += 1;
  }
  const count = (outcome: BatteryOutcome): number => items.filter((i) => i.outcome === outcome).length;
  return {
    generatedAt: new Date().toISOString(),
    model: options.modelLabel ?? 'unknown',
    items,
    summary: {
      items: items.length,
      correct: count('correct'),
      wrong: count('wrong'),
      empty: count('empty'),
      honest: count('honest'),
      grounded: items.filter((i) => i.grounded).length,
      byClass,
    },
  };
}

/**
 * Item-4 presenter: labels the stages already in a bot transcript — act
 * titles per stdin line, derivation/verdict evidence lines, outcome —
 * in plain words, for demo/video narration. Pure; hermetic-tested.
 */
export function presentTranscript(input: {
  readonly spec: BatterySpec;
  readonly stdin: readonly string[];
  readonly output: string;
  readonly wallsMs: number;
  readonly outcome: BatteryOutcome;
  readonly failureClass: string | null;
  readonly searchStatus?: string;
}): string[] {
  const lines = input.stdin.filter((l) => l.trim() !== '/exit');
  const out: string[] = [`=== ${input.spec.name} [${input.spec.className}] ===`];
  lines.forEach((line, i) => {
    out.push(`Act ${i + 1} (${i === lines.length - 1 ? 'question' : 'premise'}): ${line}`);
  });
  const evidence = input.output
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && DERIVATION_EVIDENCE.test(l))
    .slice(0, 6);
  out.push(`Reasoning present in transcript (${(input.wallsMs / 1000).toFixed(1)}s):`);
  out.push(...(evidence.length ? evidence.map((l) => `  >> ${l}`) : ['  >> (no derivation lines — narration only)']));
  if (input.searchStatus) out.push(`Search: ${input.searchStatus}`);
  out.push(
    `Outcome: ${input.outcome}${input.failureClass ? ` — failure class: ${input.failureClass}` : ''}`
  );
  return out;
}
