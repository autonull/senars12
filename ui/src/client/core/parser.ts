/**
 * Parser chain (TODO32 §1.7/§4 S1). Narsese is detected first; deterministic
 * heuristics and lazy, capability-gated LM translators share one contract.
 * Admission is never here — a proposal above threshold still goes through the
 * composer's gates; low-confidence proposals require inline confirmation and
 * unparseable input becomes an explicit retryable `unparsed` turn.
 */
import { $lmProvider } from './lm-provider';
import { $capabilities } from './capabilities';
import { mountTestApi } from './store';
import { lmTranslatorParser } from './lm-translator';

export type ParserTaskType = 'belief' | 'question' | 'goal' | 'command';

export interface ParserProvenance {
  readonly parserId: string;
  readonly parserLabel: string;
  readonly method?: string;
}

export interface ParserProposal {
  readonly parserId: string;
  readonly text: string;
  readonly taskType: ParserTaskType;
  readonly confidence: number;
  readonly provenance: ParserProvenance;
  readonly explanation?: string;
}

export interface ParserRejection {
  readonly rejected: string;
}

export type ParserProposalList = readonly ParserProposal[];

export type ParserReturn = ParserProposal | ParserProposalList | ParserRejection | null;

export interface ParserContext {
  readonly signal?: AbortSignal;
  readonly mode?: string;
  readonly threshold?: number;
}

export interface Parser {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly capabilities: readonly string[];
  readonly priority: number;
  readonly available: () => boolean;
  parse(input: string, context: ParserContext): ParserReturn | Promise<ParserReturn>;
}

export interface ParserAttempt {
  readonly parserId: string;
  readonly status: 'proposal' | 'no-match' | 'rejected' | 'error' | 'aborted' | 'unavailable';
  readonly confidence?: number;
  readonly reason?: string;
}

export type ParseStatus = 'accepted' | 'needs-confirmation' | 'unparsed';

export interface ParseResolution {
  readonly input: string;
  readonly status: ParseStatus;
  readonly proposal?: ParserProposal;
  /** Every candidate the chain produced, ordered by descending confidence. */
  readonly proposals: readonly ParserProposal[];
  readonly attempts: readonly ParserAttempt[];
  readonly reason?: string;
  readonly template?: string;
  readonly threshold: number;
}

export const PARSER_CONFIDENCE_THRESHOLD = 0.8;

const DEFAULT_NARSESE_TEMPLATE = '<bird --> animal>.';

const taskTypeFor = (text: string): ParserTaskType => {
  const trimmed = text.trim();
  if (trimmed.endsWith('?')) return 'question';
  if (trimmed.endsWith('!')) return 'goal';
  if (trimmed.endsWith(';')) return 'command';
  return 'belief';
};

export const looksLikeNarsese = (text: string): boolean => {
  const trimmed = text.trim();
  return /-->|<->|==>|=>/.test(trimmed) || /^[<(].*[.?!;]$/.test(trimmed);
};

const withTaskPunctuation = (text: string, taskType: ParserTaskType): string => {
  const trimmed = text.trim();
  const mark =
    taskType === 'question' ? '?' : taskType === 'goal' ? '!' : taskType === 'command' ? ';' : '.';
  return trimmed.endsWith(mark) ? trimmed : `${trimmed}${mark}`;
};

const narseseParser: Parser = {
  id: 'narsese',
  label: 'Narsese',
  description: 'Deterministic Narsese parser; bypasses translators.',
  capabilities: ['narsese'],
  priority: 100,
  available: () => true,
  parse: (input) => {
    const text = input.trim();
    if (!looksLikeNarsese(text)) return null;
    const taskType = taskTypeFor(text);
    return {
      parserId: 'narsese',
      text: withTaskPunctuation(text, taskType),
      taskType,
      confidence: 1,
      provenance: { parserId: 'narsese', parserLabel: 'Narsese', method: 'grammar' },
    };
  },
};

const normalizeTerm = (value: string): string =>
  value
    .trim()
    .replace(/[.!?;]+$/, '')
    .replace(/\s+/g, '_')
    .toLowerCase();

const INHERITANCE_PATTERNS: ReadonlyArray<{
  readonly pattern: RegExp;
  readonly build: (match: RegExpMatchArray) => { subject: string; predicate: string };
  readonly question?: boolean;
}> = [
  {
    pattern: /^(?:all\s+)?(.+?)\s+are\s+(?:an?\s+)?(.+?)[.!?]?$/i,
    build: (m) => ({ subject: m[1] ?? '', predicate: m[2] ?? '' }),
  },
  {
    pattern: /^(?:every\s+)?(.+?)\s+is\s+(?:an?\s+)?(.+?)[.!?]?$/i,
    build: (m) => ({ subject: m[1] ?? '', predicate: m[2] ?? '' }),
  },
  {
    pattern: /^are\s+(.+?)\s+(.+?)\?$/i,
    build: (m) => ({ subject: m[1] ?? '', predicate: m[2] ?? '' }),
    question: true,
  },
];

const heuristicParser: Parser = {
  id: 'heuristic',
  label: 'Heuristic',
  description: 'Deterministic "X is/are a Y" inheritance patterns without an LM.',
  capabilities: ['natural-language', 'heuristic'],
  priority: 50,
  available: () => true,
  parse: (input) => {
    const text = input.trim();
    if (!text) return null;
    for (const entry of INHERITANCE_PATTERNS) {
      const match = text.match(entry.pattern);
      if (!match) continue;
      const { subject, predicate } = entry.build(match);
      const s = normalizeTerm(subject);
      const p = normalizeTerm(predicate);
      if (!s || !p) continue;
      const taskType: ParserTaskType = entry.question ? 'question' : taskTypeFor(text);
      return {
        parserId: 'heuristic',
        text: `<${s} --> ${p}>${entry.question ? '?' : taskType === 'goal' ? '!' : '.'}`,
        taskType,
        confidence: 0.55,
        provenance: { parserId: 'heuristic', parserLabel: 'Heuristic', method: 'is-a' },
        explanation: `Interpreted "${subject.trim()}" as ${s} and "${predicate.trim()}" as ${p}.`,
      };
    }
    return null;
  },
};

export const templateForUnparsed = (input: string): string => {
  const words = input
    .replace(/[^a-zA-Z0-9\s_-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase())
    .slice(0, 2);
  if (words.length === 0) return DEFAULT_NARSESE_TEMPLATE;
  const [subject, predicate] = words;
  return predicate ? `<${subject} --> ${predicate}>.` : `<${subject}>.`;
};

const parsers = new Map<string, Parser>();

export const registerParser = (parser: Parser): void => {
  if (parsers.has(parser.id)) throw new Error(`Parser "${parser.id}" is already registered`);
  parsers.set(parser.id, parser);
};

const BUILTIN_PARSERS = [narseseParser, heuristicParser, lmTranslatorParser];

const registerBuiltins = (): void => {
  for (const parser of BUILTIN_PARSERS) parsers.set(parser.id, parser);
};

registerBuiltins();

export const resetParsers = (): void => {
  parsers.clear();
  registerBuiltins();
};

export const getParser = (id: string): Parser | undefined => parsers.get(id);

export const getParsers = (): Parser[] =>
  [...parsers.values()].sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));

export const parserFor = (id: string): Parser | undefined => getParser(id);

const isAbortError = (error: unknown): boolean =>
  error instanceof DOMException
    ? error.name === 'AbortError'
    : error instanceof Error && error.name === 'AbortError';

const isProposal = (value: ParserReturn): value is ParserProposal =>
  typeof value === 'object' && value !== null && 'text' in value && 'confidence' in value;

const isRejection = (value: ParserReturn): value is ParserRejection =>
  typeof value === 'object' && value !== null && 'rejected' in value;

const normalizeProposals = (result: ParserReturn): ParserProposal[] => {
  if (isProposal(result)) return [result];
  if (Array.isArray(result)) return result.filter(isProposal);
  return [];
};

/** Resolve input through the registered parser chain in priority order. */
export async function parseInput(
  input: string,
  context: ParserContext = {}
): Promise<ParseResolution> {
  const threshold = context.threshold ?? PARSER_CONFIDENCE_THRESHOLD;
  const text = input.trim();
  const attempts: ParserAttempt[] = [];
  const proposals: ParserProposal[] = [];
  let bestAccepted: ParserProposal | undefined;
  const rejectionReasons: string[] = [];

  const rank = (a: ParserProposal, b: ParserProposal): number =>
    b.confidence - a.confidence ||
    (getParser(b.parserId)?.priority ?? 0) - (getParser(a.parserId)?.priority ?? 0) ||
    a.parserId.localeCompare(b.parserId);

  const consider = (raw: ParserProposal): void => {
    const confidence = Math.max(0, Math.min(1, raw.confidence));
    const proposal = { ...raw, confidence };
    proposals.push(proposal);
    if (confidence >= threshold && (!bestAccepted || confidence > bestAccepted.confidence)) {
      bestAccepted = proposal;
    }
  };

  for (const parser of getParsers()) {
    if (context.signal?.aborted) {
      attempts.push({ parserId: parser.id, status: 'aborted', reason: 'aborted' });
      break;
    }
    if (!parser.available()) {
      attempts.push({ parserId: parser.id, status: 'unavailable' });
      continue;
    }
    try {
      const result = await parser.parse(text, { ...context, threshold });
      if (context.signal?.aborted) {
        attempts.push({ parserId: parser.id, status: 'aborted', reason: 'aborted' });
        break;
      }
      if (isProposal(result) || Array.isArray(result)) {
        const candidates = normalizeProposals(result);
        if (candidates.length === 0) {
          attempts.push({ parserId: parser.id, status: 'no-match' });
          continue;
        }
        for (const candidate of candidates) consider(candidate);
        const maxConfidence = Math.max(...candidates.map((candidate) => candidate.confidence));
        attempts.push({
          parserId: parser.id,
          status: 'proposal',
          confidence: Math.max(0, Math.min(1, maxConfidence)),
        });
        // A high-confidence deterministic parser ends the chain; collect all
        // alternatives that parser proposed but skip slower later parsers.
        if (candidates.some((candidate) => candidate.confidence >= threshold)) break;
      } else if (isRejection(result)) {
        attempts.push({ parserId: parser.id, status: 'rejected', reason: result.rejected });
        rejectionReasons.push(`${parser.label}: ${result.rejected}`);
      } else {
        attempts.push({ parserId: parser.id, status: 'no-match' });
      }
    } catch (error) {
      if (context.signal?.aborted || isAbortError(error)) {
        attempts.push({ parserId: parser.id, status: 'aborted', reason: 'aborted' });
        break;
      }
      const reason = error instanceof Error ? error.message : String(error);
      attempts.push({ parserId: parser.id, status: 'error', reason });
      rejectionReasons.push(`${parser.label}: ${reason}`);
    }
  }

  const ranked = [...proposals].sort(rank);
  if (bestAccepted) {
    return {
      input: text,
      status: 'accepted',
      proposal: bestAccepted,
      proposals: ranked,
      attempts,
      threshold,
    };
  }
  if (ranked.length > 0) {
    const best = ranked[0]!;
    const ambiguity =
      ranked.length > 1 ? ` · ${ranked.length} candidates` : '';
    return {
      input: text,
      status: 'needs-confirmation',
      proposal: best,
      proposals: ranked,
      attempts,
      reason: `Below confidence threshold (${best.confidence.toFixed(2)} < ${threshold.toFixed(2)})${ambiguity}`,
      threshold,
    };
  }
  const attempted = attempts
    .filter((attempt) => attempt.status === 'no-match' || attempt.status === 'rejected')
    .map((attempt) => attempt.parserId);
  const reason =
    rejectionReasons[0] ??
    (attempted.length > 0
      ? `No parser produced a formal task (tried: ${attempted.join(', ')})`
      : 'No parser is available for this input');
  return {
    input: text,
    status: 'unparsed',
    proposals: [],
    attempts,
    reason,
    template: templateForUnparsed(text),
    threshold,
  };
}

export const parserDescriptors = (): Array<{
  id: string;
  label: string;
  description?: string;
  capabilities: readonly string[];
  priority: number;
  available: boolean;
}> =>
  getParsers().map((parser) => ({
    id: parser.id,
    label: parser.label,
    description: parser.description,
    capabilities: parser.capabilities,
    priority: parser.priority,
    available: parser.available(),
  }));

export const lmCapabilityAvailable = (): boolean =>
  ($capabilities.get().has('language') || $capabilities.get().has('lmTranslator')) &&
  $lmProvider.get().available &&
  $lmProvider.get().id !== 'unknown';

if (typeof window !== 'undefined') {
  mountTestApi('parsers', {
    list: parserDescriptors,
    parse: (input: string, context?: ParserContext) => parseInput(input, context),
    threshold: PARSER_CONFIDENCE_THRESHOLD,
  });
}
