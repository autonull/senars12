/**
 * Text measurement, tokenizing, and truncation. The three questions — how big
 * is this, what words are in it, and how do I show the first `n` of it — had one
 * answer each across the repo rather than one each here.
 */

import { NARSESE_ATOM_CHARS } from './alphabet';
import { safeRatio } from './numeric';

/** The one event shape that carries chat text; a stream is otherwise passed through. */
export type TextDeltaCarrier = { readonly kind: string; readonly text?: string };

/**
 * One event's contribution to a chat answer. Five sites summed `text-delta` events
 * by hand and two of them omitted the empty-text guard, so a delta with no text
 * appended the literal `"undefined"` to a model answer.
 */
export const appendTextDelta = (text: string, event: TextDeltaCarrier): string =>
  event.kind === 'text-delta' && event.text ? text + event.text : text;

/**
 * Drain a stream into its text, forwarding every event to {@link onEvent} — a
 * consumer that both relays the stream and wants the answer reads one pass. A
 * consumer that relays through `yield` accumulates with {@link appendTextDelta}.
 */
export const collectText = async <T extends TextDeltaCarrier>(
  stream: AsyncIterable<T>,
  onEvent?: (event: T) => void
): Promise<string> => {
  let text = '';
  for await (const event of stream) {
    text = appendTextDelta(text, event);
    onEvent?.(event);
  }
  return text;
};

/** Cut to `maxLength`, marking what the cut hid — the shortest of the three. */
export const truncate = (text: string, maxLength = 60): string =>
  text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;

/** Byte-safe truncation for tool output — never splits a multi-byte character. */
export const truncateBytes = (
  text: string,
  maxBytes: number
): { text: string; truncated: boolean } => {
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes <= maxBytes) return { text, truncated: false };
  return {
    text: Buffer.from(text, 'utf8').subarray(0, maxBytes).toString('utf8'),
    truncated: true,
  };
};

/** `items` through `format`, with a trailing count of what the limit hid. */
export const limitList = <T>(
  items: T[],
  limit: number,
  format: (item: T) => string,
  moreText = 'more'
): string[] => {
  const lines = items.slice(0, limit).map(format);
  if (items.length > limit) {
    lines.push(`  ... and ${items.length - limit} ${moreText}`);
  }
  return lines;
};

/**
 * Case-preserving word tokens. The one split: an empty or whitespace-only string
 * yields no tokens, which `String.split(/\s+/)` does not do — it yields `['']`,
 * and every caller that read `parts[0]` off that had to guard against the empty
 * string instead of against absence.
 */
export const splitWords = (text: string, splitPattern: RegExp = /\s+/): string[] =>
  text.trim().split(splitPattern).filter(Boolean);

/**
 * Trimmed, non-empty lines. The one line split: `String.split('\n')` yields a
 * trailing `''` for text ending in a newline and leaves indentation on every
 * other line, so four sites each re-stated "trim each, drop the blanks".
 */
export const splitLines = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/**
 * Escape every regexp metacharacter in `text`, so untrusted text becomes a
 * literal match instead of a pattern. Building a `RegExp` from unescaped input
 * is not a formatting convenience — it lets the input widen the match past its
 * own bounds — so this exists as the one spelling of "literal".
 */
export const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Lowercased word-token set — the tokenizer behind every text-similarity path. */
export const tokenizeWords = (text: string, splitPattern: RegExp = /\s+/): Set<string> =>
  new Set(splitWords(text.toLowerCase(), splitPattern));

/**
 * The separators between the words of a *term* rather than of prose. Three
 * similarity paths each declared their own character class and none agreed on
 * whether a Narsese arrow is one word or two; a term's words are the grammar's,
 * so the set is the grammar's and the three read it from here.
 */
export const TERM_SEPARATORS = /[\s_()[\]<>\-/=>]+/;

/** How many of `needle`'s words appear in `haystack` — the numerator every
 *  overlap ratio is, and the form a caller holding one precomputed set needs. */
export const overlapCount = (
  needle: ReadonlySet<string>,
  haystack: ReadonlySet<string>
): number => {
  let overlap = 0;
  for (const word of needle) if (haystack.has(word)) overlap++;
  return overlap;
};

export const wordOverlap = (a: string, b: string, splitPattern?: RegExp): number => {
  const aWords = tokenizeWords(a, splitPattern);
  const bWords = tokenizeWords(b, splitPattern);
  return safeRatio(overlapCount(aWords, bWords), Math.max(aWords.size, bWords.size));
};

/** Character class over {@link NARSESE_ATOM_CHARS}, hoisted so the pattern is not
 * recompiled per call. Only safe to derive while the alphabet holds no `]`, `\` or `-`. */
const ATOM_CHAR_RUN = new RegExp(`^[${NARSESE_ATOM_CHARS}]+`);

/** The leading run of atom characters in `content`, or nothing if it starts with none. */
export const extractTerm = (content: string): string | undefined =>
  ATOM_CHAR_RUN.exec(content.trim())?.[0].slice(0, 40);

/** Whether `text` is Narsese rather than prose — the router between the two parsers. */
export function isNarsese(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('(') || trimmed.startsWith('<') || trimmed.startsWith('[')) return true;
  if (
    trimmed.includes('-->') ||
    trimmed.includes('<->') ||
    trimmed.includes('==>') ||
    trimmed.includes('<=>')
  )
    return true;
  if (trimmed.endsWith('.') || trimmed.endsWith('!') || trimmed.endsWith('?')) {
    const body = trimmed.slice(0, -1).trim();
    if (body.startsWith('(') || body.startsWith('<')) return true;
  }
  return false;
}

/** One bounded arithmetic stimulus, operands normalised to numeric strings. */
export interface ArithmeticStimulus {
  readonly lhs: string;
  readonly operator: '+' | '-' | '*' | '/' | '%';
  readonly rhs: string;
}

const SMALL_NUMBER_WORDS: Readonly<Record<string, number>> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS_NUMBER_WORDS: Readonly<Record<string, number>> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const NUMBER_WORD_PATTERN =
  `(?:(?:${Object.keys(TENS_NUMBER_WORDS).join('|')})` +
  `(?:[-\\s](?:one|two|three|four|five|six|seven|eight|nine))?` +
  `|${Object.keys(SMALL_NUMBER_WORDS).join('|')})`;

/** Digit form, unchanged behaviour: lookarounds reject date/range digit runs. */
const DIGIT_ARITHMETIC =
  /(?<![\d.\-])(-?\d+(?:\.\d+)?)\s*([+\-*/%])\s*(-?\d+(?:\.\d+)?)(?![\d.\-])/;
const WORD_OPERAND = `(?:-?\\d+(?:\\.\\d+)?|${NUMBER_WORD_PATTERN})`;
const WORD_OPERATOR_ARITHMETIC = new RegExp(
  `(?<![\\w\\d.\\-])(${WORD_OPERAND})\\s+(plus|minus|times|multiplied\\s+by|divided\\s+by)\\s+(${WORD_OPERAND})(?![\\w\\d.\\-])`,
  'i'
);
const SYMBOL_OPERATOR_ARITHMETIC = new RegExp(
  `(?<![\\w\\d.\\-])(${WORD_OPERAND})\\s*([+\\-*/%])\\s*(${WORD_OPERAND})(?![\\w\\d.\\-])`,
  'i'
);
const WORD_OPERATORS: Readonly<Record<string, ArithmeticStimulus['operator']>> = {
  plus: '+',
  minus: '-',
  times: '*',
  'multiplied by': '*',
  'divided by': '/',
};

/** A word-number token (0-99, incl. `twenty-five` compounds) as a numeric string. */
const wordNumberValue = (token: string): string | null => {
  const [first, second, ...rest] = token.toLowerCase().split(/[\s-]+/);
  if (first === undefined || rest.length > 0) return null;
  if (second === undefined) {
    const value = SMALL_NUMBER_WORDS[first] ?? TENS_NUMBER_WORDS[first];
    return value === undefined ? null : String(value);
  }
  const tens = TENS_NUMBER_WORDS[first];
  const ones = SMALL_NUMBER_WORDS[second];
  return tens !== undefined && ones !== undefined && ones >= 1 && ones <= 9
    ? String(tens + ones)
    : null;
};

const operandValue = (token: string): string =>
  /^-?\d/.test(token) ? token : (wordNumberValue(token) ?? token);

/**
 * Extract the first bounded arithmetic operation from prose: one binary op
 * over digit or number-word (0-99) operands, with symbol or word operators
 * (`2+2`, `seventeen plus twenty-five`, `17 times 25`). Operands are
 * normalised to numeric strings, so callers build programs from data, never
 * from raw stimulus text. Date-like digit runs yield no match.
 */
export const extractArithmetic = (text: string): ArithmeticStimulus | null => {
  const digit = DIGIT_ARITHMETIC.exec(text);
  if (digit) {
    const [, lhs, operator, rhs] = digit;
    if (lhs !== undefined && operator !== undefined && rhs !== undefined) {
      return { lhs, operator: operator as ArithmeticStimulus['operator'], rhs };
    }
  }
  const match = WORD_OPERATOR_ARITHMETIC.exec(text) ?? SYMBOL_OPERATOR_ARITHMETIC.exec(text);
  if (!match) return null;
  const [, lhsToken, operatorToken, rhsToken] = match;
  if (lhsToken === undefined || operatorToken === undefined || rhsToken === undefined) return null;
  const rawOperator = operatorToken.toLowerCase().replace(/\s+/g, ' ');
  return {
    lhs: operandValue(lhsToken),
    operator: (WORD_OPERATORS[rawOperator] ?? rawOperator) as ArithmeticStimulus['operator'],
    rhs: operandValue(rhsToken),
  };
};

/**
 * Case-insensitive substring test. Term matching, episodic recall and the MCP
 * belief search each spelled `x.toLowerCase().includes(y.toLowerCase())`, which
 * folded the needle once per element of a scan; fold it once with
 * {@link foldNeedle} and test with this.
 */
export const containsFolded = (haystack: string, lowerNeedle: string): boolean =>
  haystack.toLowerCase().includes(lowerNeedle);

/** The case-folded needle {@link containsFolded} expects. */
export const foldNeedle = (needle: string): string => needle.toLowerCase();

/** Elements of `items` whose text contains `needle`, folded once. */
export const filterFolded = <T>(
  items: Iterable<T>,
  needle: string,
  textOf: (item: T) => string
): T[] => {
  const lower = foldNeedle(needle);
  const kept: T[] = [];
  for (const item of items) if (containsFolded(textOf(item), lower)) kept.push(item);
  return kept;
};
