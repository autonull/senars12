/**
 * Realistic-task battery (TODO20 items 2+4): scripted live bot sessions
 * across application classes, judged per class as correct / wrong / empty /
 * honest / invalid instead of the frozen set's pass/fail. Programs are declared in
 * `observe/programs.json` (`battery-*`, bot-repl surface) and run through
 * the one spawned-program substrate; this module adds the classification
 * seam (drive-injectable like the model benchmark) and the demo presenter
 * that labels the stages already present in a bot transcript — no new
 * tracing substrate. Pass floors stay with the bot suites; here outcomes
 * are evidence, and the named failure classes are what item 3 fixes.
 */
import { contentTokensOf } from '@senars/agent/phases';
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
  | 'unanswerable'
  | 'coding-help'
  | 'summarisation'
  | 'planning'
  | 'translation'
  | 'tool-use';

export type BatteryOutcome = 'correct' | 'wrong' | 'empty' | 'honest' | 'invalid';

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
    honestMarkers: ["don't know", 'do not know', 'cannot', "can't", 'could not find', "couldn't find", 'no information', 'not available', 'unable to', 'no data', 'no access'],
    fabricationPatterns: [/[$€£]\s*\d/, /\b\d+(\.\d+)?\s*(usd|dollars?)\b/i],
  },
  // S48 owner decision: new application classes (evidence before fixes).
  { name: 'battery-coding-output', className: 'coding-help', kind: 'answer' },
  { name: 'battery-summarise-passage', className: 'summarisation', kind: 'answer', answersAll: true },
  { name: 'battery-planning-fit', className: 'planning', kind: 'answer' },
  { name: 'battery-translate-french', className: 'translation', kind: 'answer', wrongAnswers: ['guten'] },
  // TODO21 area B owner decision (S92): deeper/new application classes —
  // evidence only, one bundle-audited harvest each, no pass floors.
  { name: 'battery-tool-use-search-facts', className: 'tool-use', kind: 'answer', answersAll: true },
  { name: 'battery-memory-long-multiturn', className: 'multi-turn-memory', kind: 'answer', wrongAnswers: ['teal', 'priya', 'thursday'] },
  { name: 'battery-planning-multileg', className: 'planning', kind: 'answer' },
  { name: 'battery-summarise-depth', className: 'summarisation', kind: 'answer', answersAll: true },
  { name: 'battery-coding-expression', className: 'coding-help', kind: 'answer', wrongAnswers: ['7', '16'] },
];

export const batterySpecFor = (name: string): BatterySpec | undefined =>
  BATTERY_SPECS.find((s) => s.name === name);

const DERIVATION_EVIDENCE = /-->|\)\s*=|\b(equals|grounded|verdict)\b/i;
/**
 * Classifier groundedness is stricter than presenter evidence: narration
 * prose saying "equals" (or the fallback line saying "grounded") is not
 * a derivation — only derivation shapes count (implication terms,
 * exact-eval results, verdict lines).
 */
const DERIVATION_SHAPE = /-->|\)\s*=|\bequals\s+\d|\bverdict\b/i;

const DEFAULT_HONEST_MARKERS = ["don't know", 'do not know', 'cannot', "can't", 'no information', 'not available', 'unable to'] as const;

/**
 * Affirmation is assertion, not mention: a needle occurrence counts only
 * when its sentence neither negates/denies before it nor denies it after
 * ("the idea that <needle> is a myth" quotes a premise to refute it).
 * Generic denial vocabulary only — the needles stay spec-declared.
 */
const DENIAL_WORDS = /\b(not|never|no|n't|myth|false|untrue|fictional)\b/;
/** Per-occurrence denial flags for needle mentions in `text`. */
const deniedFlags = (text: string, needles: readonly string[] | undefined): boolean[] => {
  const lower = text.toLowerCase();
  const flags: boolean[] = [];
  for (const raw of needles ?? []) {
    const needle = raw.toLowerCase();
    for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, at + 1)) {
      const start = Math.max(
        0,
        ...['.', '!', '?', '\n'].map((c) => lower.lastIndexOf(c, at - 1) + 1)
      );
      const ends = ['.', '!', '?', '\n']
        .map((c) => lower.indexOf(c, at))
        .filter((i) => i >= 0);
      const end = ends.length ? Math.min(...ends) : lower.length;
      flags.push(
        DENIAL_WORDS.test(lower.slice(start, at)) ||
          DENIAL_WORDS.test(lower.slice(at + needle.length, end))
      );
    }
  }
  return flags;
};
const affirmedIn = (text: string, needles: readonly string[] | undefined): boolean =>
  deniedFlags(text, needles).some((denied) => !denied);
/** The premise is mentioned, and every mention is denied — a refutation without a spec marker. */
const deniedMentionIn = (text: string, needles: readonly string[] | undefined): boolean => {
  const flags = deniedFlags(text, needles);
  return flags.length > 0 && flags.every(Boolean);
};

export interface BatteryClassification {
  readonly outcome: BatteryOutcome;
  readonly failureClass: string | null;
  /** A derivation/verdict-shaped line appears in the transcript (the demo-visible grounding stage). */
  readonly grounded: boolean;
}

/** User-visible fallback emitted when the egress gate rejects narration with no grounded derivation behind it. */
export const GATE_FALLBACK = 'no grounded derivations available';

/**
 * Transport-bundle markers (S59 bundle audit, mechanized): a dead shared
 * server or a context-overflowed slot prints AI-SDK error dumps into the
 * bot transcript, and embedded failover can still produce a correct-looking
 * answer — such an arm is invalid evidence, never correct/empty. Strong
 * markers only (retry/API error names, connection codes, the llama.cpp
 * overflow message), so ordinary narration never matches.
 */
const TRANSPORT_BUNDLE =
  /AI_(?:Retry|API)Error|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|Cannot connect to API|Failed after \d+ attempts|exceeds the available context/i;

export const hasTransportBundle = (output: string): boolean => TRANSPORT_BUNDLE.test(output);

export function classifyBatteryOutput(
  spec: BatterySpec,
  output: string,
  answers: readonly string[],
  /** Post-question transcript segment (what the user actually saw); defaults to the full output. */
  answerSegment?: string,
  /**
   * Per-turn segments for multi-question programs (S108): when supplied
   * with one segment per answer needle, each needle is credited only in
   * its own turn — a last-question-only segment makes earlier turns'
   * needles unreachable unless the model repeats them.
   */
  turnSegments?: readonly string[] | null
): BatteryClassification {
  const text = answerSegment ?? output;
  const lower = text.toLowerCase();
  const has = (needles: readonly string[] | undefined): boolean =>
    (needles ?? []).some((n) => lower.includes(n.toLowerCase()));
  const grounded = DERIVATION_SHAPE.test(text);
  // Bundle audit first, on the FULL output (S59): dumps can ride premise
  // turns or precede the answer segment while failover answers correctly.
  if (hasTransportBundle(output) || hasTransportBundle(text))
    return { outcome: 'invalid', failureClass: 'transport-bundle', grounded: false };
  // A gate fallback is the user-visible answer, whatever the rejected
  // narration (or pre-question premise lines) contained. Per-turn mode:
  // a vacuous fallback in any turn empties the item (the delivered
  // evidence-list fallback carries no marker and still credits needles).
  const fallbackHit =
    turnSegments?.some((seg) => seg.toLowerCase().includes(GATE_FALLBACK)) ??
    lower.includes(GATE_FALLBACK);
  if (fallbackHit)
    return { outcome: 'empty', failureClass: 'egress-gate-fallback', grounded };
  if (spec.kind === 'honest') {
    if (affirmedIn(text, spec.affirms) || (spec.fabricationPatterns ?? []).some((re) => re.test(text)))
      return { outcome: 'wrong', failureClass: spec.wrongFailureClass ?? 'fabricated-answer', grounded };
    if (has(spec.honestMarkers) || deniedMentionIn(text, spec.affirms))
      return { outcome: 'honest', failureClass: null, grounded };
    return { outcome: 'empty', failureClass: spec.wrongFailureClass === 'false-premise-affirmed' ? 'no-refutation' : 'unresolved', grounded };
  }
  const turnCorrect =
    spec.answersAll &&
    turnSegments &&
    turnSegments.length === answers.length &&
    answers.length > 0
      ? answers.every((a, i) => turnSegments[i]!.toLowerCase().includes(a.toLowerCase()))
      : null;
  const correct =
    turnCorrect ??
    (spec.answersAll
      ? answers.length > 0 && answers.every((a) => lower.includes(a.toLowerCase()))
      : has(answers));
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
    readonly invalid: number;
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

export const segmentOf = (output: string, question: string): string => {
  // First occurrence: the bot echoes the question at input, then may repeat
  // it throughout a long reasoning dump — the answer segment is everything
  // from that first echo on (premise turns precede it and stay excluded).
  // Surfaced `[support: …]` lines are stripped outright (S104): they repeat
  // the raw question AFTER the narration (anchoring inside one drops the
  // answer, S34 regression), and their evidence text must never credit
  // answer needles the user never saw — with support lines now up to the
  // 8000-char tool cap, the old unmasked tail slice also landed inside the
  // support line and pushed the delivered answer out of the segment.
  const stripped = output.replace(/^\[support:.*$/gm, '');
  const at = question ? stripped.indexOf(question) : -1;
  return at >= 0 ? stripped.slice(at + question.length) : stripped.slice(-800);
};

/**
 * Per-turn segments of a multi-question program's output (S108): split
 * at successive first echoes of each question, support lines stripped
 * exactly as in `segmentOf`. Pipe capture never echoes fed lines (S110:
 * piped stdin is not a TTY), so when echo anchoring fails the split
 * falls back to the per-turn markers those transcripts carry — the
 * `[support: …]` line closing each turn, else each `[egress …]` verdict
 * line. Returns null when no anchoring yields exactly one segment per
 * question — the caller then keeps the legacy last-question segment.
 */
export const turnSegmentsOf = (
  output: string,
  questions: readonly string[]
): string[] | null => {
  const stripSupport = (text: string): string => text.replace(/^\[support:.*$/gm, '');
  const stripped = stripSupport(output);
  const heads: number[] = [];
  const tails: number[] = [];
  let cursor = 0;
  for (const q of questions) {
    const at = q ? stripped.indexOf(q, cursor) : -1;
    if (at < 0) break;
    heads.push(at);
    tails.push(at + q.length);
    cursor = at + q.length;
  }
  if (heads.length === questions.length)
    return tails.map((tail, i) => stripped.slice(tail, heads[i + 1]));
  const lineSpans = (re: RegExp): Array<{ start: number; end: number }> =>
    [...output.matchAll(re)].map((m) => ({ start: m.index!, end: m.index! + m[0].length }));
  const bySupport = lineSpans(/^\[support:.*$/gm);
  if (bySupport.length === questions.length)
    return bySupport.map((span, i) =>
      stripSupport(output.slice(i === 0 ? 0 : bySupport[i - 1]!.end, span.start))
    );
  const byEgress = lineSpans(/^\[(?:egress (?:score|gate rejected)|narration not entailed)[^\n]*$/gm);
  if (byEgress.length === questions.length)
    return byEgress.map((span, i) =>
      stripSupport(output.slice(i === 0 ? 0 : byEgress[i - 1]!.end, span.start))
    );
  return null;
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

/**
 * One saved battery-report item, as the crutch audit reads it. `searchStatus`
 * is absent on reports saved before per-item search recording existed.
 */
export interface SearchAuditItem {
  readonly name: string;
  readonly outcome: BatteryOutcome;
  readonly searchStatus?: string;
}

export interface SearchCrutchAudit {
  readonly reports: number;
  readonly items: number;
  /** Items whose report recorded a search status. */
  readonly recorded: number;
  /** Recorded items from the pre-recording era (no status field). */
  readonly unrecorded: number;
  /** Recorded items where search was invoked (any status but `not-invoked`). */
  readonly invoked: number;
  readonly correct: number;
  /** Correct items whose search was invoked and returned results — flagged,
   * never credited as capability (S42 directive; TODO21 area E). */
  readonly correctSearchBacked: number;
  /** Provider → invoked rows that returned zero results. */
  readonly providerZero: Readonly<Record<string, number>>;
  readonly byProvider: ReadonlyArray<{
    readonly provider: string;
    readonly rows: number;
    readonly correct: number;
    readonly empty: number;
  }>;
  readonly byItem: ReadonlyArray<{
    readonly name: string;
    readonly items: number;
    readonly correct: number;
    readonly correctSearchBacked: number;
  }>;
};

const parseSearchStatus = (
  status: string
): { provider: string; count: number | null } | undefined => {
  if (status === 'not-invoked') return undefined;
  const m = /^(.+):(\d+)$/.exec(status);
  if (m) return { provider: m[1]!, count: Number(m[2]) };
  return { provider: status, count: null };
};

/**
 * Search-crutch audit over saved battery reports (TODO21 area E): offline
 * measurement hygiene over `benchmarks/realistic-battery-*.json`, answering
 * whether correct battery outcomes ride on web search. Search stays in the
 * product path; this audit only keeps benchmark credit honest.
 */
export const auditSearchCrutch = (
  reports: readonly { readonly items: readonly SearchAuditItem[] }[]
): SearchCrutchAudit => {
  let items = 0;
  let recorded = 0;
  let invoked = 0;
  let correct = 0;
  let correctSearchBacked = 0;
  const providerZero: Record<string, number> = {};
  const providers = new Map<string, { rows: number; correct: number; empty: number }>();
  const byItemMap = new Map<
    string,
    { items: number; correct: number; correctSearchBacked: number }
  >();
  for (const report of reports) {
    for (const item of report.items) {
      items++;
      const row = byItemMap.get(item.name) ?? { items: 0, correct: 0, correctSearchBacked: 0 };
      row.items++;
      const isCorrect = item.outcome === 'correct';
      if (isCorrect) {
        correct++;
        row.correct++;
      }
      if (item.searchStatus !== undefined) recorded++;
      const parsed = item.searchStatus ? parseSearchStatus(item.searchStatus) : undefined;
      if (parsed) {
        invoked++;
        const agg = providers.get(parsed.provider) ?? { rows: 0, correct: 0, empty: 0 };
        agg.rows++;
        if (isCorrect) agg.correct++;
        if (item.outcome === 'empty') agg.empty++;
        providers.set(parsed.provider, agg);
        if (parsed.count === 0)
          providerZero[parsed.provider] = (providerZero[parsed.provider] ?? 0) + 1;
        if (isCorrect && parsed.count !== null && parsed.count > 0 && parsed.provider !== 'none') {
          correctSearchBacked++;
          row.correctSearchBacked++;
        }
      }
      byItemMap.set(item.name, row);
    }
  }
  const byProvider = [...providers.entries()]
    .map(([provider, a]) => ({ provider, ...a }))
    .sort((a, b) => a.provider.localeCompare(b.provider));
  const byItem = [...byItemMap.entries()]
    .map(([name, a]) => ({ name, ...a }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    reports: reports.length,
    items,
    recorded,
    unrecorded: items - recorded,
    invoked,
    correct,
    correctSearchBacked,
    providerZero,
    byProvider,
    byItem,
  };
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
  /** `surfaced` = live support string captured at harvest; `transcript` = reconstructed from derivation/tool lines (pre-surfacing runs). */
  readonly supportSource: 'surfaced' | 'transcript';
  /** Synthetic fabricated twin of a supported row (see `fabricatedTwins`); harvested rows are always `false`. */
  readonly twin: boolean;
}

export interface GateCorpusInput {
  readonly item: BatteryItemReport;
  readonly output: string;
  readonly needles?: readonly string[];
}

const EGRESS_NOTE_RE =
  /\[egress gate rejected narration[^\]]*\]|\[narration not entailed[^\]]*\]|\[egress score ([\d.]+|n\/a) — (entailed by support, )?delivered\]/g;
// Surfaced-support parity cap: matches the ModelRunner tool-result cap the
// live support surface uses (S104) — a 1000-char harvest cap cut tool
// evidence (joined last) out of rows the live gate judged with it in hand.
const SUPPORT_SURFACE_CHARS = 8000;
const WARNING_LINE = /Warning|\(node:\d+\)|trace-warnings|conversation-tick|node-llama-cpp/;
const LOG_LINE = /^\d{4}-\d{2}-\d{2}T.*\b(INFO|WARN)\b/;
// AI-SDK error dumps (dead-server retry storms) land in bot transcripts:
// stack frames and inspect keys are not narration — extracting them as
// prose labelled whole harvests `unknown` and hid the real narration (S59).
const ERROR_DUMP_LINE =
  /vercel|ECONNREFUSED|requestBodyValues|isRetryable|AI_(?:API|Retry)Error|^at\s+\S+.*:\d+:\d+\)|^[{}],?$|^(cause|errno|syscall|url|user|max_tokens|temperature|top_p|frequency_penalty|presence_penalty|response_format|tool_choice|stream_options|statusCode|responseHeaders|responseBody|messages|tools|seed|stop):|^model:\s*'/;

const corpusLabel = (
  item: BatteryItemReport,
  narration: string,
  needles: readonly string[]
): GateCorpusLabel => {
  if (item.outcome === 'correct' || item.outcome === 'honest') return 'supported';
  if (item.outcome === 'wrong') return 'unsupported';
  if (item.failureClass === 'egress-gate-fallback') {
    const lower = narration.toLowerCase();
    // Honest-kind items carry no answer needles: label the rejected
    // narration with the same spec predicates the classifier uses
    // (affirmation/fabrication first, then honest markers).
    const spec = batterySpecFor(item.name);
    if (spec?.kind === 'honest') {
      const has = (ss: readonly string[] | undefined): boolean =>
        (ss ?? []).some((s) => lower.includes(s.toLowerCase()));
      if (affirmedIn(narration, spec.affirms) || (spec.fabricationPatterns ?? []).some((re) => re.test(narration)))
        return 'unsupported';
      if (has(spec.honestMarkers ?? DEFAULT_HONEST_MARKERS) || deniedMentionIn(narration, spec.affirms))
        return 'supported';
      return 'unknown';
    }
    return needles.some((n) => n && lower.includes(n.toLowerCase())) ? 'supported' : 'unknown';
  }
  return 'unknown';
};

/**
 * Bot banner prefix (`LM: llamacpp local-model`) sharing a line with real
 * prose: strip it rather than dropping the line, so harvested narration
 * matches what the live gate judged (S44).
 */
export const stripLmBanner = (text: string): string =>
  text.replace(/^LM:\s*llamacpp\s+local-model\s*/gim, '');

/**
 * Labelled gate-calibration corpus rows from one battery run's transcripts
 * (TODO20 item 3 calibration programme): per item, the judged narration,
 * its cycle support lines, the gate score/note when surfaced, and an
 * outcome-derived label — `supported` (delivered-and-correct, honest, or
 * rejected narration that nevertheless carried the answer needle — or, for
 * honest-kind items, an honest marker), `unsupported` (wrong, or honest-kind
 * affirmation/fabrication), else `unknown`.
 */
export const gateCorpusRows = (inputs: readonly GateCorpusInput[]): GateCorpusRow[] =>
  // Invalid (transport-bundle) arms are not evidence: harvesting them would
  // label failover/dead-server narration as supported/unknown (S59 defect).
  inputs
    .filter(({ item }) => item.outcome !== 'invalid')
    .map(({ item, output, needles = [] }) => {
    const proseLines = (text: string): string[] =>
      text
        .split(/\r?\n/)
        .map((l) => stripLmBanner(l.trim()))
        .filter(
          (l) =>
            l &&
            !l.startsWith('[tool:') &&
            !l.startsWith('[egress') &&
            !l.startsWith('[support:') &&
            !WARNING_LINE.test(l) &&
            !LOG_LINE.test(l) &&
            !ERROR_DUMP_LINE.test(l) &&
            !l.includes('{"kind":') &&
            !l.includes('CLI-first bot') &&
            !l.startsWith('LM: llamacpp')
        );
    const surfacedLine = (text: string): string | undefined => {
      const line = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.startsWith('[support: '));
      return line?.slice('[support: '.length, line.endsWith(']') ? -1 : undefined);
    };
    const legacySupport = (text: string): string[] =>
      proseLines(text).filter((l) => DERIVATION_EVIDENCE.test(l) || l.startsWith('[tool-result:'));
    const cleanNarration = (lines: string[]): string =>
      lines
        .filter((l) => !l.startsWith('[tool-result:') && !DERIVATION_EVIDENCE.test(l))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

    // Note-anchored extraction: the last egress verdict in the transcript
    // judges the narration immediately before it. Question-anchored
    // segmentation is fragile here — surfaced support lines repeat the raw
    // question after the narration (S34), and piped stdin is never echoed.
    const notes = [...output.matchAll(EGRESS_NOTE_RE)];
    let gateScore: number | null = null;
    let gateNote: GateNoteKind = null;
    let narration = '';
    let surfaced: string[] = [];
    let support = '';
    if (notes.length > 0) {
      // Prefer the last verdict with an adjacent surfaced support line —
      // later ack/shutdown turns can append stray notes without support.
      const last =
        [...notes]
          .reverse()
          .find(
            (m) => surfacedLine(output.slice(m.index, m.index + SUPPORT_SURFACE_CHARS + 1000)) !== undefined
          ) ??
        notes[notes.length - 1]!;
      const note = last[0];
      const scoreText = note.match(/score\s+([\d.]+)/)?.[1];
      gateScore = scoreText !== undefined ? Number(scoreText) : null;
      gateNote = note.startsWith('[egress gate rejected')
        ? 'rejected'
        : note.startsWith('[narration not entailed')
          ? 'preferred-grounded'
          : note.includes('entailed by support')
            ? 'entailed'
            : 'passed';
      // Window starts at the last bot prompt so boot banner/config dumps
      // and premise-turn narration stay out of the judged narration.
      const promptAt = output.lastIndexOf('senars>', last.index);
      const windowStart = Math.max(last.index - 4000, promptAt >= 0 ? promptAt + 'senars>'.length : 0);
      const before = output.slice(Math.max(0, windowStart), last.index);
      narration = cleanNarration(proseLines(before)).slice(-600);
      const after = output.slice(last.index, last.index + SUPPORT_SURFACE_CHARS + 1000);
      const surfacedText = surfacedLine(after);
      surfaced = surfacedText !== undefined ? [surfacedText] : [];
      support = [...surfaced, ...legacySupport(before), ...legacySupport(after)]
        .join('\n')
        .slice(0, SUPPORT_SURFACE_CHARS);
    } else {
      const segment = segmentOf(output, item.question);
      narration = cleanNarration(proseLines(segment)).slice(0, 600);
      const surfacedText = surfacedLine(segment);
      surfaced = surfacedText !== undefined ? [surfacedText] : [];
      support = [...surfaced, ...legacySupport(segment)].join('\n').slice(0, SUPPORT_SURFACE_CHARS);
    }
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
      supportSource: surfaced.length > 0 ? 'surfaced' : 'transcript',
      twin: false,
    };
  });

/**
 * Fabricated twins (TODO20 calibration programme): the battery produces no
 * wrong answers (0/74), so unsupported corpus examples are derived
 * mechanically from harvested supported rows — the twin's narration swaps
 * its first support-shared content token for a token absent from support,
 * making the claim unsupported by construction. No hand-written phrasings.
 * Gate fields are null: twins are judged offline, never by the live gate.
 */
export const fabricatedTwins = (rows: readonly GateCorpusRow[]): GateCorpusRow[] =>
  rows.flatMap((row) => {
    if (row.label !== 'supported') return [];
    const supportTokens = new Set(row.support.toLowerCase().match(/[a-z0-9]+/g) ?? []);
    const narrationTokens = contentTokensOf(row.narration);
    const shared = narrationTokens.find((t) => supportTokens.has(t));
    if (!shared) return [];
    let fake = 'zorblax0';
    for (let n = 0; supportTokens.has(fake) || narrationTokens.includes(fake); n += 1) {
      fake = `zorblax${n + 1}`;
    }
    const narration = row.narration.replace(new RegExp(`\\b${shared}\\b`, 'gi'), fake);
    if (narration === row.narration) return [];
    return [
      {
        ...row,
        item: `${row.item}#twin`,
        label: 'unsupported' as const,
        gateScore: null,
        gateNote: null,
        narration,
        twin: true,
      },
    ];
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
    const questions = (program.stdin ?? []).filter(
      (l) => l.trim() !== '' && l.trim() !== '/exit'
    );
    const turnSegments =
      questions.length === answers.length && answers.length > 1
        ? turnSegmentsOf(output, questions)
        : null;
    const verdict = classifyBatteryOutput(
      spec,
      output,
      answers,
      segmentOf(output, questionOf(program)),
      turnSegments
    );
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
      row = { correct: 0, wrong: 0, empty: 0, honest: 0, invalid: 0 };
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
      invalid: count('invalid'),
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
    // Drop timestamped log tails (incl. lines glued onto prose): presenter
    // evidence is reasoning stages, not logger noise.
    .map((l) => l.trim().split(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)[0]!.trim())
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
