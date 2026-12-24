/** Phase narration — support entailment, discourse vocabulary, and tool-evidence verbalization. */

import { envInt } from '@senars/config';

/**
 * Deterministic support credit (TODO20 item 3): the learned gate head is
 * not separable on matched correct/fabricated narration (calibration probe:
 * fabricated median above correct), so when cycle support exists, a
 * narration whose every content token appears in that support is
 * credited regardless of head score, with one measured exception (TODO21
 * area A, S92): absent tokens confined to generic discourse vocabulary
 * (`CONTENT_DISCOURSE_TOKENS`) do not defeat credit. Fabricated or topical
 * tokens absent from support stay rejected. (A tau=0.9 coverage credit was adopted at S36
 * on a one-row corpus margin and reverted at S38 when the grown corpus
 * stopped meeting the pre-registered adoption criteria — see
 * `pnpm gate:corpus:eval`.)
 */
const CONTENT_STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'was', 'were', 'with', 'that', 'this', 'from', 'into', 'about',
  'have', 'has', 'had', 'will', 'would', 'there', 'their', 'they', 'them', 'then', 'than',
  'when', 'what', 'which', 'your', 'you', 'our', 'all', 'any', 'can', 'could', 'should',
]);

/**
 * Generic discourse vocabulary: evaluative adjectives, epistemic hedges and
 * reporting verbs — manner, not claim content (TODO21 area A census of
 * baseline failures). Absent tokens from this set alone do not defeat
 * support credit; absent claim tokens (topical words, numbers, names)
 * still do. Adopted at the pre-registered criteria (`pnpm gate:corpus:eval`:
 * surfaced balanced 77%→80%, +4 rows, seed unchanged, London guard intact).
 */
export const CONTENT_DISCOURSE_TOKENS = new Set([
  'wonderful', 'lovely', 'great', 'nice', 'excellent', 'good', 'choice', 'noted', 'unable',
  'find', 'finds', 'appears', 'seems', 'information', 'publicly', 'available', 'currently',
  'unfortunately', 'sorry', 'really', 'actually', 'basically', 'simply', 'answer', 'question',
]);

/**
 * Symmetric spelling canonicalization for entailment matching: UK/US
 * variants (-our-/-or-, -ise/-ize) are the same claim token, so a correct
 * narration is not rejected for spelling 'favorite' against a stored
 * 'favourite'. Applied to both sides — absent claims stay absent.
 */
export const canonicalToken = (t: string): string =>
  /^\d+$/.test(t)
    ? t
    : t.replace(/our/g, 'or').replace(/iz(e|ed|ing)$/, 'is$1').replace(/yz(e|ed|ing)$/, 'ys$1');

/** Content tokens of a text: digits, plus long non-stopword words — the entailment claim vocabulary. */
export const contentTokensOf = (text: string): string[] =>
  (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((t) => /^\d+$/.test(t) || (t.length >= 3 && !CONTENT_STOPWORDS.has(t)))
    .map(canonicalToken);

/**
 * Light suffix stemmer for entailment matching (TODO21 area A, S110
 * adoption): a claim token credits when its stem appears in support
 * (translation against translate) or in stemmed discourse vocabulary
 * (answers against answer). Adopted live under the pre-registered
 * criteria over the discourse incumbent (`pnpm gate:corpus:eval`:
 * +3 surfaced rows, +2 on held-out S110 harvest rows with zero negative
 * flips, seed balanced accuracy unchanged, London guard intact).
 * Numerics are never stemmed — the numeric guard stays exact.
 */
export const stemToken = (t: string): string => {
  if (/^\d+$/.test(t) || t.length <= 3) return t;
  let s = t;
  if (s.endsWith('ies') && s.length > 4) s = `${s.slice(0, -3)}y`;
  else if (s.endsWith('ion') && s.length > 5) s = s.slice(0, -3);
  else if (s.endsWith('ingly') && s.length > 7) s = s.slice(0, -5);
  else if (s.endsWith('edly') && s.length > 6) s = s.slice(0, -4);
  else if (s.endsWith('ing') && s.length > 5) s = s.slice(0, -3);
  else if (s.endsWith('ed') && s.length > 4) s = s.slice(0, -2);
  else if (s.endsWith('es') && s.length > 4) s = s.slice(0, -2);
  else if (s.endsWith('s') && !s.endsWith('ss') && s.length > 3) s = s.slice(0, -1);
  if (s.endsWith('e') && s.length > 3) s = s.slice(0, -1);
  return s;
};

const STEMMED_DISCOURSE_TOKENS = new Set([...CONTENT_DISCOURSE_TOKENS].map(stemToken));

/**
 * Configurable wrong-answer tolerance (TODO21 area A, S92 decision): the
 * maximum number of absent claim tokens support credit tolerates beyond
 * generic discourse absences. Default 0 — the strict 0-wrong posture is
 * the shipped behaviour byte-for-byte; loosening happens only as an
 * explicit operator act via `SENARS_EGRESS_MISSING_TOKEN_BUDGET`, never
 * as silent drift (absent/invalid/negative all resolve strict). This is
 * a posture surface, not an adoption: the pre-registered corpus criteria
 * still govern what the default may become (`pnpm gate:corpus:eval`
 * sweeps these budgets offline — as defaults they stay killed). Numeric
 * claims are never tolerated at any budget.
 */
export const egressMissingTokenBudget = (): number =>
  Math.max(0, envInt('SENARS_EGRESS_MISSING_TOKEN_BUDGET', 0));

interface SearchEvidenceResult {
  title?: unknown;
  snippet?: unknown;
  url?: unknown;
}

const evidenceResultsOf = (value: unknown, depth = 0): SearchEvidenceResult[] | undefined => {
  if (depth > 3 || typeof value !== 'object' || value === null) return undefined;
  const record = value as Record<string, unknown>;
  if (Array.isArray(record.results)) return record.results as SearchEvidenceResult[];
  return evidenceResultsOf(record.content, depth + 1);
};

const jsonStringField = (raw: string, field: string): string[] =>
  [...raw.matchAll(new RegExp(`"${field}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'g'))].map((m) => {
    try {
      return JSON.parse(`"${m[1]}"`) as string;
    } catch {
      return m[1] ?? '';
    }
  });

const FLAT = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * Extractive fallback for gate-rejected narration with no derivations behind
 * it (S102/S103 live: bing:5 search in hand, correct krone narration
 * rejected at 0.60, user left with vacuous "No grounded derivations
 * available."). Renders structured search evidence verbatim — title, snippet,
 * url — so the user sees the sources the model consumed; plain-string or
 * non-search tool evidence never renders as an answer. Returns '' when no
 * search-shaped result is present (caller keeps the derivations message).
 */
export const verbalizeToolEvidence = (toolEvidence: readonly string[]): string => {
  const lines: string[] = [];
  for (const entry of toolEvidence) {
    const sep = entry.indexOf(': ');
    const raw = sep >= 0 ? entry.slice(sep + 2) : entry;
    let results: SearchEvidenceResult[] | undefined;
    try {
      results = evidenceResultsOf(JSON.parse(raw) as unknown);
    } catch {
      const snippets = jsonStringField(raw, 'snippet');
      const titles = jsonStringField(raw, 'title');
      const urls = jsonStringField(raw, 'url');
      results = snippets.map((snippet, i) => ({ title: titles[i], url: urls[i], snippet }));
    }
    for (const r of results ?? []) {
      const title = typeof r.title === 'string' ? FLAT(r.title) : '';
      const snippet = typeof r.snippet === 'string' ? FLAT(r.snippet) : '';
      const url = typeof r.url === 'string' ? FLAT(r.url) : '';
      if (!title && !snippet) continue;
      lines.push(`- ${[title, snippet].filter(Boolean).join(' — ')}${url ? ` (${url})` : ''}`);
      if (lines.length >= 5) break;
    }
    if (lines.length >= 5) break;
  }
  return lines.length > 0 ? `Tool evidence:\n${lines.join('\n')}` : '';
};

export const narrationEntailedBySupport = (
  narration: string,
  support: string,
  missingTokenBudget: number = egressMissingTokenBudget()
): boolean => {
  if (!support.trim()) return false;
  const supportTokens = new Set(
    (support.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(canonicalToken)
  );
  const content = contentTokensOf(narration);
  if (content.length === 0) return false;
  // Numeric claims are always required present; topical absences reject;
  // generic discourse absences alone still credit (TODO21 area A), as do
  // stem variants of supported/discourse tokens (S110 adoption above).
  if (!content.filter((t) => /^\d+$/.test(t)).every((t) => supportTokens.has(t))) return false;
  const stemmedSupport = new Set([...supportTokens].map(stemToken));
  const absentClaims = new Set(
    content.filter(
      (t) =>
        !stemmedSupport.has(stemToken(t)) &&
        !CONTENT_DISCOURSE_TOKENS.has(t) &&
        !STEMMED_DISCOURSE_TOKENS.has(stemToken(t))
    )
  );
  return absentClaims.size <= Math.max(0, missingTokenBudget);
};
