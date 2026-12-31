import { describe, expect, it } from 'vitest';
import { THEME_NAMES, TOKENS } from '../../src/client/styles/tokens.generated';
import {
  blockGlyphId,
  GLYPHS,
  glyphFor,
  glyphText,
  sourceGlyphId,
} from '../../src/client/utils/glyph-registry';

const REQUIRED_IDS = [
  'belief', 'goal', 'question', 'contradiction', 'nal', 'lm', 'perceived', 'human', 'peer',
  'history', 'verified', 'inspect', 'compose', 'configure', 'knowledge', 'console', 'test',
  'memory', 'checkpoint', 'cycles', 'budget', 'unknown',
] as const;

const CATEGORIES = new Set(['kind', 'source', 'status', 'surface', 'action', 'purpose']);

function luminance(hex: string): number {
  const m = hex.match(/^#([0-9a-f]{6})$/i) ?? hex.match(/^#([0-9a-f]{3})$/i);
  if (!m) return -1;
  let h = m[1];
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const lin = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
}

const ratio = (a: number, b: number) =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

describe('craft: glyph registry', () => {
  it('registers every P0 kind/source/status glyph (TODO34)', () => {
    for (const id of REQUIRED_IDS) expect(glyphFor(id), id).toBeDefined();
  });

  it('has unique ids and unique glyphs — one glyph, one meaning', () => {
    expect(new Set(GLYPHS.map((g) => g.id)).size).toBe(GLYPHS.length);
    expect(new Set(GLYPHS.map((g) => g.glyph)).size).toBe(GLYPHS.length);
  });

  it('every entry carries a label, a valid category, and no magnitude', () => {
    for (const g of GLYPHS) {
      expect(g.label.trim().length, g.id).toBeGreaterThan(0);
      expect(CATEGORIES.has(g.category), g.id).toBe(true);
      expect(g.glyph, g.id).not.toMatch(/[0-9%]/);
    }
  });

  it('maps free-form provenance sources to source glyphs, unknown when unrecognized', () => {
    expect(sourceGlyphId('nal-derivation:42')).toBe('nal');
    expect(sourceGlyphId('LM proposal')).toBe('lm');
    expect(sourceGlyphId('human-authored')).toBe('human');
    expect(sourceGlyphId('peer:node-7')).toBe('peer');
    expect(sourceGlyphId('perception:sensor')).toBe('perceived');
    expect(sourceGlyphId('some-unregistered-feed')).toBe('unknown');
    for (const id of ['nal', 'lm', 'human', 'peer', 'perceived', 'unknown']) {
      expect(glyphFor(sourceGlyphId(id)), id).toBeDefined();
    }
  });

  it('maps only epistemic notebook block kinds to glyphs', () => {
    expect(blockGlyphId('claim')).toBe('belief');
    expect(blockGlyphId('goal')).toBe('goal');
    expect(blockGlyphId('question')).toBe('question');
    expect(blockGlyphId('derivation')).toBe('nal');
    expect(blockGlyphId('budget')).toBe('budget');
    expect(blockGlyphId('unparsed')).toBe('unknown');
    expect(blockGlyphId('heading')).toBeUndefined();
    expect(blockGlyphId('paragraph')).toBeUndefined();
  });

  it('resolves aliases to their canonical entry and nothing for unknown ids', () => {
    expect(glyphFor('derivation')).toBe(glyphFor('nal'));
    expect(glyphFor('drives')).toBe(glyphFor('cycles'));
    expect(glyphFor('no-such-glyph')).toBeUndefined();
    expect(glyphText('no-such-glyph')).toBe('');
  });

  for (const theme of THEME_NAMES) {
    it(`hue tokens exist and clear 3:1 on the base surface in ${theme}`, () => {
      const tokens = TOKENS[theme];
      const bg = luminance(tokens['colors.semantic.bg-base']);
      expect(bg).toBeGreaterThanOrEqual(0);
      for (const g of GLYPHS) {
        const hue = tokens[g.hue];
        expect(hue, `${theme} ${g.id} hue ${g.hue}`).toBeDefined();
        expect(ratio(luminance(hue), bg), `${theme} ${g.id}`).toBeGreaterThanOrEqual(2.9);
      }
    });
  }
});
