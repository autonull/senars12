import { getOrInsert } from '@senars/util/collections';
import { LruCache } from '@senars/util/lru-cache';
import type { Term } from '@senars/terms';
import { isValidAtomSymbol, termParser, toAtomSymbol } from '@senars/terms';
import { COPULA_SYMBOLS } from '@senars/terms/operators';

/** Legacy infix spellings the grammar still reads (`narsese.peggy` LEGACY_KINDS). */
const LEGACY_OPS = ['&&', '||', '=>', ',/'] as const;
/** Binary operators, longest first. `COPULA_SYMBOLS` is already length-sorted. */
const BINARY_OPS = [...COPULA_SYMBOLS, ...LEGACY_OPS, '&', '|'].toSorted(
  (a, b) => b.length - a.length
);
const VAR_SIGILS = new Set(['?', '$', '#', '*', '%']);
const PUNCT = new Set(['.', '!', '@', ';']);
const VAR_STOP = new Set('(){}[]<>",.;?!@%&|^-=');
const WORD_STOP = new Set('(){}[]<>",.;?!@&|^-=');
/** Coloned atoms (`profile:test`) parse as operation callees; keep them whole. */
const COLONED_ATOM = /^[A-Za-z0-9_^]+(?::[A-Za-z0-9_^]+)+$/;

type Token =
  | { readonly kind: 'word' | 'var' | 'quoted' | 'truth' | 'punct' | 'op'; readonly text: string }
  | { readonly kind: 'neg' | 'comma' | 'sep'; readonly text: string }
  | { readonly kind: 'open' | 'close'; readonly text: string };

const tokenize = (input: string): Token[] => {
  const tokens: Token[] = [];
  const prevOperandEnd = (): boolean => {
    const p = tokens.at(-1);
    return (
      !!p && (p.kind === 'word' || p.kind === 'var' || p.kind === 'quoted' || p.kind === 'close')
    );
  };
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const rest = input.slice(i);
    if (ch === '%') {
      const m = /^%(\d+(?:\.\d+)?)(?:;(\d+(?:\.\d+)?))?%/.exec(rest);
      if (m) {
        tokens.push({ kind: 'truth', text: m[2] ? `%${m[1]};${m[2]}%` : `%${m[1]}%` });
        i += m[0].length;
        continue;
      }
    }
    if (ch === '"') {
      const end = input.indexOf('"', i + 1);
      const stop = end === -1 ? input.length : end + 1;
      tokens.push({ kind: 'quoted', text: input.slice(i, stop) });
      i = stop;
      continue;
    }
    if ('([{'.includes(ch)) {
      tokens.push({ kind: 'open', text: ch });
      i++;
      continue;
    }
    if (')]}'.includes(ch)) {
      tokens.push({ kind: 'close', text: ch });
      i++;
      continue;
    }
    if (ch === '<') {
      const op = rest.startsWith('<->') ? '<->' : rest.startsWith('<=>') ? '<=>' : null;
      if (op && prevOperandEnd()) {
        tokens.push({ kind: 'op', text: op });
        i += 3;
      } else {
        tokens.push({ kind: 'open', text: '<' });
        i++;
      }
      continue;
    }
    if (ch === '>') {
      tokens.push({ kind: 'close', text: '>' });
      i++;
      continue;
    }
    if (ch === ',') {
      if (rest.startsWith(',/')) {
        tokens.push({ kind: 'op', text: ',/' });
        i += 2;
      } else {
        tokens.push({ kind: 'comma', text: ',' });
        i++;
      }
      continue;
    }
    if (VAR_SIGILS.has(ch)) {
      let j = i + 1;
      while (j < input.length && !/\s/.test(input[j]!) && !VAR_STOP.has(input[j]!)) j++;
      tokens.push(
        j === i + 1 && ch === '?'
          ? { kind: 'punct', text: '?' }
          : { kind: 'var', text: input.slice(i, j) }
      );
      i = j;
      continue;
    }
    if (PUNCT.has(ch)) {
      tokens.push({ kind: 'punct', text: ch });
      i++;
      continue;
    }
    const op = BINARY_OPS.find((o) => rest.startsWith(o));
    if (op) {
      // `&&`/`||` are shadowed by the single-char tokens in the grammar's
      // ordered operator alternation; write the canonical single-char form.
      tokens.push({ kind: 'op', text: op === '&&' ? '&' : op === '||' ? '|' : op });
      i += op.length;
      continue;
    }
    if (rest.startsWith('--')) {
      tokens.push({ kind: 'neg', text: '--' });
      i += 2;
      continue;
    }
    if (ch === '-' || ch === '=') {
      tokens.push({ kind: 'sep', text: ch });
      i++;
      continue;
    }
    if (
      (ch === '\\' || ch === '/') &&
      (i + 1 >= input.length || /[\s()[\]{}<>,]/.test(input[i + 1]!))
    ) {
      tokens.push({ kind: 'word', text: ch });
      i++;
      continue;
    }
    let j = i;
    while (j < input.length) {
      const c = input[j]!;
      if (/\s/.test(c) || WORD_STOP.has(c) || VAR_SIGILS.has(c)) break;
      j++;
    }
    if (j === i) {
      tokens.push({ kind: 'sep', text: ch });
      i++;
      continue;
    }
    tokens.push({ kind: 'word', text: input.slice(i, j) });
    i = j;
  }
  return tokens;
};

/** A lone word keeps its spelling when the grammar accepts it; phrases snake-case. */
const atomWord = (w: string): string =>
  w === '\\' || w === '/' || isValidAtomSymbol(w) || COLONED_ATOM.test(w) ? w : toAtomSymbol(w);

/** Consecutive words (the LLM multi-word-phrase deviation) collapse to one atom;
 * a stray `-`/`=` between words is a separator, not a word. Separators with no
 * preceding word are dropped. */
const resolvePhrases = (tokens: readonly Token[]): Token[] => {
  const out: Token[] = [];
  let phrase: string[] = [];
  let sawSep = false;
  const flush = (): void => {
    if (!phrase.length) return;
    const text =
      phrase.length === 1 && !sawSep
        ? atomWord(phrase[0]!)
        : phrase
            .map(toAtomSymbol)
            .filter((p) => !/^_+$/.test(p))
            .join('_') || '_';
    out.push({ kind: 'word', text });
    phrase = [];
    sawSep = false;
  };
  for (const t of tokens) {
    if (t.kind === 'word') {
      phrase.push(t.text);
    } else if (t.kind === 'sep') {
      if (phrase.length) sawSep = true;
    } else {
      flush();
      out.push(t);
    }
  }
  flush();
  return out;
};

const spaceBetween = (prev: Token, cur: Token): boolean => {
  if (cur.kind === 'close' || cur.kind === 'comma' || cur.kind === 'punct') return false;
  if (prev.kind === 'open' || prev.kind === 'neg') return false;
  if (
    cur.kind === 'open' &&
    (prev.kind === 'word' || prev.kind === 'var' || prev.kind === 'quoted' || prev.kind === 'close')
  )
    return false;
  return true;
};

const render = (tokens: readonly Token[]): string =>
  tokens
    .map((t, idx) => (idx === 0 || !spaceBetween(tokens[idx - 1]!, t) ? t.text : ` ${t.text}`))
    .join('');

/** A binary operator or comma at depth 0 means the statement is unwrapped. */
const needsWrap = (tokens: readonly Token[]): boolean => {
  let depth = 0;
  for (const t of tokens) {
    if (t.kind === 'open') depth++;
    else if (t.kind === 'close') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (t.kind === 'op' || t.kind === 'comma')) return true;
  }
  return false;
};

/**
 * Canonicalize common LLM Narsese deviations so the parser and firewall accept
 * semantically-correct output from any model:
 * - multi-word phrases -> snake_case atoms (`(senior developer)` is one atom in
 *   operand position, and inside products each comma component is one atom)
 * - top-level "A --> B" without enclosing parens -> wrapped
 * Canonical Narsese passes through unchanged in meaning: delimiters (`<>`,
 * `()`, `{}`, `[]`), relations (`(*, harm, self)`), variables, quoted atoms and
 * truth values are structural tokens, never phrase text, so normalization is
 * idempotent and parse-preserving.
 */
export const normalizeNarsese = (input: string): string => {
  const t = input.trim();
  if (!t) return t;
  const tokens = resolvePhrases(tokenize(t));
  let split = tokens.length;
  while (split > 0 && (tokens[split - 1]!.kind === 'punct' || tokens[split - 1]!.kind === 'truth'))
    split--;
  const core = tokens.slice(0, split);
  const body = render(core);
  return `${needsWrap(core) ? `(${body})` : body}${render(tokens.slice(split))}`;
};

/**
 * Parse results are keyed on raw ingress text, so the cache is an untrusted
 * input surface: without a capacity bound a distinct utterance per request
 * grows it without limit. `LruCache` restores the AIKR bound and keeps the
 * hot firewall path allocation-free on a hit.
 */
const PARSE_CACHE_CAP = 2048;
const parseCache = new LruCache<string, Term | null>(PARSE_CACHE_CAP);

/** Parse with normalization; cached for firewall hot paths. Null when unparseable. */
export const parseNarseseLenient = (narsese: string): Term | null => {
  const key = narsese.trim();
  return getOrInsert(parseCache, key, () => {
    let term: Term | null = null;
    for (const candidate of [key, normalizeNarsese(key)]) {
      try {
        term = termParser.parse(candidate.replace(/[.?!]$/, ''));
        break;
      } catch {
        /* try next form */
      }
    }
    return term;
  });
};
