/**
 * Glyph registry — the one table of mnemonic glyphs (TODO34 P0, AGENTS.ui.md §2.2).
 *
 * Every emoji/glyph in chrome comes from here: no ad-hoc emoji in components.
 * A glyph encodes kind/source/action/status only — never magnitude (quantities
 * stay numeric). Every entry carries a label and a hue token so the glyph is
 * always redundant with text and color, never color alone. Glyphs whose badge
 * must be earned (`verified`) are data here; callers must only render them
 * when the computation backing them actually ran (honesty rules, §2.1).
 */

export type GlyphCategory = 'kind' | 'source' | 'status' | 'surface' | 'action' | 'purpose';

export interface GlyphEntry {
  readonly id: string;
  readonly glyph: string;
  readonly label: string;
  /** Token path (e.g. `colors.cognitiveLens.belief.primary`) carrying this glyph's hue. */
  readonly hue: string;
  readonly category: GlyphCategory;
}

const entry = (e: GlyphEntry): GlyphEntry => e;

export const GLYPHS: readonly GlyphEntry[] = [
  // Epistemic kinds (entity kinds — hue + glyph + shape, never hue alone)
  entry({ id: 'belief', glyph: '◆', label: 'Belief', hue: 'colors.cognitiveLens.belief.primary', category: 'kind' }),
  entry({ id: 'goal', glyph: '🎯', label: 'Goal', hue: 'colors.cognitiveLens.goal.primary', category: 'kind' }),
  entry({ id: 'question', glyph: '❓', label: 'Question', hue: 'colors.primitive.info', category: 'kind' }),
  // Provenance sources (who/what produced a claim)
  entry({ id: 'nal', glyph: '🧮', label: 'NAL-derived', hue: 'colors.source.nal.primary', category: 'source' }),
  entry({ id: 'lm', glyph: '🤖', label: 'LM-proposed', hue: 'colors.source.lm.primary', category: 'source' }),
  entry({ id: 'perceived', glyph: '📥', label: 'Perceived', hue: 'colors.source.perceived.primary', category: 'source' }),
  entry({ id: 'human', glyph: '👤', label: 'Human', hue: 'colors.source.human.primary', category: 'source' }),
  entry({ id: 'peer', glyph: '👥', label: 'Peer', hue: 'colors.source.peer.primary', category: 'source' }),
  // Earned / epistemic status
  entry({ id: 'contradiction', glyph: '⚡', label: 'Contradiction', hue: 'colors.cognitiveLens.contradiction.primary', category: 'status' }),
  entry({ id: 'verified', glyph: '✅', label: 'Verified', hue: 'colors.epistemic.verified.primary', category: 'status' }),
  entry({ id: 'invalid', glyph: '❌', label: 'Verification failed', hue: 'colors.primitive.error', category: 'status' }),
  entry({ id: 'unknown', glyph: '◌', label: 'Unknown / abstained', hue: 'colors.epistemic.unknown.primary', category: 'status' }),
  entry({ id: 'cycles', glyph: '🧠', label: 'Reasoning cycles', hue: 'colors.surfaceKind.notebook.primary', category: 'status' }),
  entry({ id: 'budget', glyph: '💰', label: 'Budget', hue: 'colors.primitive.warning', category: 'status' }),
  // Surfaces
  entry({ id: 'graph', glyph: '🕸️', label: 'Graph', hue: 'colors.surfaceKind.graph.primary', category: 'surface' }),
  entry({ id: 'notebook', glyph: '📓', label: 'Notebook', hue: 'colors.surfaceKind.notebook.primary', category: 'surface' }),
  entry({ id: 'knowledge', glyph: '📚', label: 'Knowledge', hue: 'colors.surfaceKind.knowledge.primary', category: 'surface' }),
  entry({ id: 'console', glyph: '🖥️', label: 'Console', hue: 'colors.surfaceKind.console.primary', category: 'surface' }),
  entry({ id: 'memory', glyph: '🗂️', label: 'Memory', hue: 'colors.epistemic.unknown.primary', category: 'surface' }),
  entry({ id: 'checkpoint', glyph: '💾', label: 'Checkpoint', hue: 'colors.source.perceived.primary', category: 'surface' }),
  // Actions
  entry({ id: 'compose', glyph: '✍️', label: 'Compose', hue: 'colors.surfaceKind.notebook.primary', category: 'action' }),
  entry({ id: 'inspect', glyph: '🔍', label: 'Inspect', hue: 'colors.surfaceKind.knowledge.primary', category: 'action' }),
  entry({ id: 'configure', glyph: '🎛️', label: 'Configure', hue: 'colors.surfaceKind.config.primary', category: 'action' }),
  entry({ id: 'history', glyph: '🕘', label: 'History / replay', hue: 'colors.epistemic.unknown.primary', category: 'action' }),
  entry({ id: 'test', glyph: '🧪', label: 'Test', hue: 'colors.epistemic.verified.primary', category: 'action' }),
  // Purpose groups (preset switcher, TODO34 P4)
  entry({ id: 'operate', glyph: '🚀', label: 'Operate', hue: 'colors.surfaceKind.graph.primary', category: 'purpose' }),
  entry({ id: 'read-write', glyph: '📖', label: 'Read / write', hue: 'colors.surfaceKind.notebook.primary', category: 'purpose' }),
  entry({ id: 'explore', glyph: '🧭', label: 'Explore', hue: 'colors.surfaceKind.knowledge.primary', category: 'purpose' }),
  entry({ id: 'instrument', glyph: '🔬', label: 'Inspect', hue: 'colors.surfaceKind.console.primary', category: 'purpose' }),
];

/** Alternate ids resolving to a canonical entry (one glyph, one meaning). */
const GLYPH_ALIASES: Readonly<Record<string, string>> = {
  derivation: 'nal',
  drives: 'cycles',
  mission: 'operate',
};

const byId = new Map(GLYPHS.map((g) => [g.id, g]));

/** Resolve a glyph id (alias-aware) to its registry entry. */
export const glyphFor = (id: string): GlyphEntry | undefined =>
  byId.get(id) ?? byId.get(GLYPH_ALIASES[id] ?? '');

/** The glyph character for an id, or '' when unregistered (never invent one). */
export const glyphText = (id: string): string => glyphFor(id)?.glyph ?? '';

/**
 * Map a free-form provenance source string (knowledge `sources[]`, server
 * vocabularies) to a registry source glyph id. Unrecognized sources resolve
 * to `unknown` (◌) — provenance we cannot name is shown as unknown, never
 * guessed (TODO34 honesty rules).
 */
export const sourceGlyphId = (source: string): string => {
  const s = source.toLowerCase();
  if (/nal|deriv|infer|deduc/.test(s)) return 'nal';
  if (/lm|model|llm|gpt/.test(s)) return 'lm';
  if (/human|user|person/.test(s)) return 'human';
  if (/peer|agent/.test(s)) return 'peer';
  if (/percept|sens|inbox|world|observ/.test(s)) return 'perceived';
  return 'unknown';
};

/**
 * Map a notebook block kind to a registry glyph id, or undefined when the
 * kind carries no epistemic-kind meaning (structural blocks stay glyph-free
 * rather than borrowing a wrong meaning).
 */
const BLOCK_GLYPHS: Readonly<Record<string, string>> = {
  claim: 'belief',
  goal: 'goal',
  question: 'question',
  derivation: 'nal',
  'derivation-record': 'nal',
  budget: 'budget',
  unparsed: 'unknown',
};

export const blockGlyphId = (kind: string): string | undefined => BLOCK_GLYPHS[kind];
