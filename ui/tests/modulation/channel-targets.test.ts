import { describe, expect, it } from 'vitest';
import { compile } from '../../src/client/modulation/compile';
import { evaluate } from '../../src/client/modulation/evaluate';
import type { Item, View } from '../../src/client/modulation/types';
import { builtinLensSpecs } from '../../src/shared/lens-schema';

/**
 * Batch 20 (TODO22 §1.1, G2): node-only channels must never land on edge
 * items. The builtin lenses assign `size` (belief/goal) and `z` (temporal)
 * across every item; edges have no size/depth to paint, and the stray
 * assignment is what raised the persistent "Unsupported channels: size"
 * chip on the default 3D surface. The channel registry declares each
 * channel's target (`of`), so evaluation filters at that seam.
 */
const view: View = {
  flags: { reducedMotion: false, highContrast: false, prefersColorScheme: 'dark' },
  timeline: { t: Number.POSITIVE_INFINITY },
};

const nodeItem: Item = {
  id: 'node:a',
  priority: 0.8,
  confidence: 0.9,
  nodeType: 'concept',
  truth: { frequency: 0.9, confidence: 0.9 },
  occurrenceTime: 1000,
};

const edgeItem: Item = {
  id: 'edge:a->b',
  priority: 0.5,
  confidence: 0.9,
  nodeType: 'edge',
  truth: { frequency: 0.5, confidence: 0.9 },
  occurrenceTime: 1000,
  source: 'node:a',
  target: 'node:b',
};

const deltaFor = (lensId: string, items: Item[]) => {
  const spec = builtinLensSpecs().find((s) => s.id === lensId);
  if (!spec) throw new Error(`unknown lens ${lensId}`);
  const mod = compile(spec);
  return evaluate(items, { id: lensId, label: '', description: '', modulation: mod }, view);
};

describe('channel targets (G2)', () => {
  it('belief lens assigns size to nodes but not edges', () => {
    const delta = deltaFor('belief', [nodeItem, edgeItem]);
    expect(delta.get('node:a')?.size).toBe(30);
    expect(delta.get('edge:a->b')?.size).toBeUndefined();
    // both-target channels still land on edges
    expect(delta.get('edge:a->b')?.color).toBeDefined();
    expect(delta.get('edge:a->b')?.opacity).toBeDefined();
  });

  it('goal lens assigns size to nodes but not edges', () => {
    const delta = deltaFor('goal', [nodeItem, edgeItem]);
    expect(delta.get('node:a')?.size).toBeDefined();
    expect(delta.get('edge:a->b')?.size).toBeUndefined();
  });

  it('temporal lens assigns z to nodes but not edges', () => {
    const delta = deltaFor('temporal', [nodeItem, edgeItem]);
    expect(delta.get('node:a')?.z).toBeDefined();
    expect(delta.get('edge:a->b')?.z).toBeUndefined();
  });
});
