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

/** Count Unicode code points (grapheme-safe-ish), not UTF-16 code units. */
export const codePoints = (text: string): number => Array.from(text).length;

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

/** Binary operator of a bounded arithmetic expression. */
export type ArithmeticOperator = '+' | '-' | '*' | '/' | '%';

/**
 * Node of a bounded arithmetic expression: a numeric leaf, or one binary
 * operation over two sub-expressions (brackets and percent-of included).
 */
export type ArithmeticNode =
  | { readonly value: string }
  | {
      readonly operator: ArithmeticOperator;
      readonly lhs: ArithmeticNode;
      readonly rhs: ArithmeticNode;
    };

const SMALL_NUMBER_WORDS: Readonly<Record<string, number>> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS_NUMBER_WORDS: Readonly<Record<string, number>> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const ONES_WORD_PATTERN = 'one|two|three|four|five|six|seven|eight|nine';
/** Longest-first so `seventeen` beats its `seven` prefix in alternation. */
const longestFirst = (words: readonly string[]): string =>
  [...words].sort((a, b) => b.length - a.length).join('|');
const UP_TO_99_PATTERN =
  `(?:(?:${longestFirst(Object.keys(TENS_NUMBER_WORDS))})(?:[-\\s](?:${ONES_WORD_PATTERN}))?` +
  `|${longestFirst(Object.keys(SMALL_NUMBER_WORDS))})`;
const HUNDRED_PATTERN =
  `(?:(?:${ONES_WORD_PATTERN})\\s+hundred|an?\\s+hundred|hundred)(?:\\s+and)?` +
  `(?:\\s+(?:${UP_TO_99_PATTERN}))?`;
const WORD_NUMBER_PATTERN = `(?:${HUNDRED_PATTERN}|${UP_TO_99_PATTERN})`;
const WORD_OPERATORS: Readonly<Record<string, ArithmeticOperator>> = {
  plus: '+',
  minus: '-',
  times: '*',
  'multiplied by': '*',
  'divided by': '/',
};

/** A 0-99 number-word part sequence (`twenty`, `five`, `twenty five`) as a value. */
const upTo99Value = (parts: readonly string[]): number | null => {
  const [first, second, ...rest] = parts;
  if (first === undefined || rest.length > 0) return null;
  if (second === undefined) {
    return SMALL_NUMBER_WORDS[first] ?? TENS_NUMBER_WORDS[first] ?? null;
  }
  const tens = TENS_NUMBER_WORDS[first];
  const ones = SMALL_NUMBER_WORDS[second];
  return tens !== undefined && ones !== undefined && ones >= 1 && ones <= 9
    ? tens + ones
    : null;
};

/** A word-number token (0-999, incl. `twenty-five` / `one hundred and five`) as a numeric string. */
const wordNumberValue = (token: string): string | null => {
  const parts = token.toLowerCase().split(/[\s-]+/).filter((p) => p !== 'and');
  const [first] = parts;
  if (first === undefined) return null;
  const hundredAt = parts.indexOf('hundred');
  if (hundredAt === -1) {
    const value = upTo99Value(parts);
    return value === null ? null : String(value);
  }
  const headParts = parts.slice(0, hundredAt);
  const head =
    headParts.length === 0 || (headParts.length === 1 && (first === 'a' || first === 'an'))
      ? 1
      : headParts.length === 1
        ? (SMALL_NUMBER_WORDS[first] ?? null)
        : null;
  if (head === null || head < 1 || head > 9) return null;
  const remainderParts = parts.slice(hundredAt + 1);
  const remainder = remainderParts.length === 0 ? 0 : upTo99Value(remainderParts);
  return remainder === null ? null : String(head * 100 + remainder);
}

interface OperandToken {
  readonly kind: 'operand';
  readonly value: string;
  readonly digit: boolean;
  readonly start: number;
  readonly end: number;
}
interface OperatorToken {
  readonly kind: 'operator';
  readonly value: ArithmeticOperator;
  readonly start: number;
  readonly end: number;
}
interface ParenToken {
  readonly kind: 'open' | 'close';
  readonly start: number;
  readonly end: number;
}
type ArithmeticToken = OperandToken | OperatorToken | ParenToken;

const WORD_OPERATOR_TOKEN = /(plus|minus|times|multiplied\s+by|divided\s+by)/iy;
const WORD_NUMBER_TOKEN = new RegExp(WORD_NUMBER_PATTERN, 'iy');
const DIGIT_TOKEN = /(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/y;
const SYMBOL_TOKEN = /[+\-*/%()]/y;

/** Scan prose into operand/operator/paren tokens; everything else is skipped character-wise. */
const tokeniseArithmetic = (text: string): ArithmeticToken[] => {
  const tokens: ArithmeticToken[] = [];
  let i = 0;
  while (i < text.length) {
    const prevChar = text[i - 1] ?? '';
    WORD_OPERATOR_TOKEN.lastIndex = i;
    const wordOperator = WORD_OPERATOR_TOKEN.exec(text);
    if (wordOperator) {
      const end = i + wordOperator[0].length;
      if (/\s/.test(prevChar) && /\s/.test(text[end] ?? '')) {
        tokens.push({
          kind: 'operator',
          value: WORD_OPERATORS[wordOperator[0].toLowerCase().replace(/\s+/g, ' ')]!,
          start: i,
          end,
        });
      }
      i = end;
      continue;
    }
    WORD_NUMBER_TOKEN.lastIndex = i;
    const wordNumber = WORD_NUMBER_TOKEN.exec(text);
    if (wordNumber) {
      const end = i + wordNumber[0].length;
      const value = wordNumberValue(wordNumber[0]);
      if (value !== null && !/[\w-]/.test(prevChar) && !/[\w-]/.test(text[end] ?? '')) {
        tokens.push({ kind: 'operand', value, digit: false, start: i, end });
      }
      i = end;
      continue;
    }
    DIGIT_TOKEN.lastIndex = i;
    const digit = DIGIT_TOKEN.exec(text);
    if (digit && !/[\d.,]/.test(prevChar) && !/[\d.,]/.test(text[i + digit[0].length] ?? '')) {
      tokens.push({
        kind: 'operand',
        value: digit[0].replace(/,/g, ''),
        digit: true,
        start: i,
        end: DIGIT_TOKEN.lastIndex,
      });
      i = DIGIT_TOKEN.lastIndex;
      continue;
    }
    SYMBOL_TOKEN.lastIndex = i;
    const symbol = SYMBOL_TOKEN.exec(text);
    if (symbol) {
      const char = symbol[0]!;
      tokens.push(
        char === '(' || char === ')'
          ? { kind: char === '(' ? 'open' : 'close', start: i, end: i + 1 }
          : { kind: 'operator', value: char as ArithmeticOperator, start: i, end: i + 1 }
      );
      i += 1;
      continue;
    }
    i += 1;
  }
  return tokens;
};

const MAX_OPERANDS = 4;
const MAX_BINARY_NODES = 5;
const MAX_DEPTH = 3;

interface ParseState {
  readonly tokens: readonly ArithmeticToken[];
  readonly text: string;
  pos: number;
  operands: number;
  binaryNodes: number;
}

const parseExpression = (state: ParseState, depth: number): ArithmeticNode | null => {
  let node = parseTerm(state, depth);
  if (node === null) return null;
  for (;;) {
    const token = state.tokens[state.pos];
    if (token?.kind !== 'operator' || (token.value !== '+' && token.value !== '-')) return node;
    if (state.operands >= MAX_OPERANDS) return node;
    state.pos += 1;
    const rhs = parseTerm(state, depth);
    if (rhs === null) return null;
    state.binaryNodes += 1;
    if (state.binaryNodes > MAX_BINARY_NODES) return null;
    node = { operator: token.value, lhs: node, rhs };
  }
};

const parseTerm = (state: ParseState, depth: number): ArithmeticNode | null => {
  let node = parseFactor(state, depth);
  if (node === null) return null;
  for (;;) {
    const token = state.tokens[state.pos];
    if (
      token?.kind !== 'operator' ||
      (token.value !== '*' && token.value !== '/' && token.value !== '%')
    ) {
      return node;
    }
    if (state.operands >= MAX_OPERANDS) return node;
    state.pos += 1;
    const rhs = parseFactor(state, depth);
    if (rhs === null) return null;
    state.binaryNodes += 1;
    if (state.binaryNodes > MAX_BINARY_NODES) return null;
    node = { operator: token.value, lhs: node, rhs };
  }
};

const parseFactor = (state: ParseState, depth: number): ArithmeticNode | null => {
  const token = state.tokens[state.pos];
  if (token === undefined) return null;
  if (token.kind === 'operator' && token.value === '-') {
    state.pos += 1;
    const inner = parseFactor(state, depth);
    if (inner === null) return null;
    if ('value' in inner) {
      return { value: inner.value.startsWith('-') ? inner.value.slice(1) : `-${inner.value}` };
    }
    state.binaryNodes += 1;
    return state.binaryNodes > MAX_BINARY_NODES
      ? null
      : { operator: '-', lhs: { value: '0' }, rhs: inner };
  }
  if (token.kind === 'open') {
    if (depth >= MAX_DEPTH) return null;
    state.pos += 1;
    const inner = parseExpression(state, depth + 1);
    if (inner === null) return null;
    if (state.tokens[state.pos]?.kind !== 'close') return null;
    state.pos += 1;
    return inner;
  }
  if (token.kind !== 'operand') return null;
  state.pos += 1;
  state.operands += 1;
  if (state.operands > MAX_OPERANDS) return null;
  let node: ArithmeticNode = { value: token.value };
  // Percent-of: `<operand> % of <factor>` ⇒ `((operand * factor) / 100)`.
  const percent = state.tokens[state.pos];
  const percentRhs = state.tokens[state.pos + 1];
  if (
    percent?.kind === 'operator' &&
    percent.value === '%' &&
    percentRhs !== undefined &&
    state.operands < MAX_OPERANDS &&
    /\bof\b/i.test(state.text.slice(percent.end, percentRhs.start))
  ) {
    state.pos += 1;
    const rhs = parseFactor(state, depth);
    if (rhs === null) return null;
    state.binaryNodes += 2;
    if (state.binaryNodes > MAX_BINARY_NODES) return null;
    node = { operator: '/', lhs: { operator: '*', lhs: node, rhs }, rhs: { value: '100' } };
  }
  return node;
};

/**
 * Extract the first bounded arithmetic expression from prose: up to 4 operands
 * under 5 binary nodes (brackets to depth 3, percent-of included), digit or
 * number-word (0-999) operands, symbol or word operators. A leading or
 * post-operator minus folds into its operand. Date-shaped adjacent digit
 * chains (`2026-12-11`) yield no match.
 */
export const extractExpression = (text: string): ArithmeticNode | null => {
  const tokens = tokeniseArithmetic(text);
  for (let start = 0; start < tokens.length; start++) {
    const first = tokens[start];
    if (
      first === undefined ||
      (first.kind !== 'operand' &&
        first.kind !== 'open' &&
        !(first.kind === 'operator' && first.value === '-'))
    ) {
      continue;
    }
    const state: ParseState = { tokens, text, pos: start, operands: 0, binaryNodes: 0 };
    const node = parseExpression(state, 0);
    if (node === null || state.binaryNodes === 0) continue;
    const slice = tokens.slice(start, state.pos);
    let adjacent = true;
    for (let i = 1; i < slice.length; i++) {
      if ((slice[i - 1]?.end ?? -1) !== slice[i]?.start) adjacent = false;
    }
    const dateLike =
      state.operands >= 3 &&
      adjacent &&
      slice.every((token) => token.kind !== 'open' && token.kind !== 'close') &&
      slice.every((token) => token.kind !== 'operand' || token.digit) &&
      slice.every((token) => token.kind !== 'operator' || token.value === '-');
    if (dateLike) {
      start = state.pos - 1;
      continue;
    }
    return node;
  }
  return null;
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
