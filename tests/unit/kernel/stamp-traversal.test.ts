import { describe, expect, it } from 'vitest';
import {
  createDerivedStamp,
  createRootStamp,
  getAncestors,
  isAncestor,
  type Stamp,
} from '../../../src/kernel/stamp';
import type { UUID } from '../../../src/kernel/types';

/**
 * Stamp-DAG traversal bench (TODO15 §1.4/S2b): the K9 independence walk must
 * stay memoized (visited-set) — a diamond-layered DAG has 2^depth paths but
 * only 2·depth stamps, so a path-enumerating walk explodes while the
 * visited-set walk is linear. Depth 24 makes the naive walk infeasible.
 */
describe('stamp DAG traversal (bench)', () => {
  const LAYERS = 24;

  const diamond = (): { store: Map<UUID, Stamp>; root: Stamp; top: Stamp } => {
    const store = new Map<UUID, Stamp>();
    const root = createRootStamp({ evidenceRefs: [{ kind: 'PRIMARY', originId: 'obs-0' }] });
    store.set(root.id, root);
    let layer: Stamp[] = [root, root];
    for (let i = 1; i <= LAYERS; i++) {
      layer = [
        createDerivedStamp(layer, `diamond-${i}-a`),
        createDerivedStamp(layer, `diamond-${i}-b`),
      ];
      for (const stamp of layer) store.set(stamp.id, stamp);
    }
    return { store, root, top: layer[0]! };
  };

  it('walks ancestors in linear time despite exponential path count', () => {
    const { store, root, top } = diamond();
    const started = performance.now();
    const ancestors = getAncestors(top, store);
    const elapsed = performance.now() - started;
    expect(ancestors.size).toBe(2 * LAYERS - 1); // both branches per layer + root, deduplicated
    expect(elapsed).toBeLessThan(1000);
    expect(isAncestor(root, top, store)).toBe(true);
  });

  it('reports non-ancestry for a disjoint root', () => {
    const { store, top } = diamond();
    const other = createRootStamp({ evidenceRefs: [{ kind: 'PRIMARY', originId: 'obs-other' }] });
    store.set(other.id, other);
    expect(isAncestor(other, top, store)).toBe(false);
    expect(getAncestors(top, store).has(other.id)).toBe(false);
  });
});
