import { describe, expect, it } from 'vitest';
import { kindClusterPositions, nodeKind } from '../../src/client/utils/kind-cluster';
import { layoutRegistry } from '../../src/client/utils/layout-registry';

describe('kind clustering', () => {
  it('normalizes node kinds from kind, type or nodeType', () => {
    expect(nodeKind({ kind: 'concept' })).toBe('concept');
    expect(nodeKind({ type: 'rule' })).toBe('rule');
    expect(nodeKind({ nodeType: 'metta:atom' })).toBe('metta:atom');
    expect(nodeKind({})).toBe('uncategorized');
  });

  it('groups members of the same kind around separate deterministic centers', () => {
    const nodes = [
      { id: 'a', data: { kind: 'concept' } },
      { id: 'b', data: { kind: 'concept' } },
      { id: 'c', data: { kind: 'rule' } },
    ];
    const first = kindClusterPositions(nodes);
    const second = kindClusterPositions(nodes);
    expect([...first.entries()]).toEqual([...second.entries()]);

    const conceptCenter = {
      x: ((first.get('a')?.x ?? 0) + (first.get('b')?.x ?? 0)) / 2,
      y: ((first.get('a')?.y ?? 0) + (first.get('b')?.y ?? 0)) / 2,
    };
    const rule = first.get('c');
    expect(rule).toBeDefined();
    expect(Math.hypot(conceptCenter.x - rule!.x, conceptCenter.y - rule!.y)).toBeGreaterThan(100);
  });

  it('drives the cluster layout on both renderers by node kind', () => {
    const cluster = layoutRegistry.get('cluster');
    expect(cluster?.surface).toBe('cluster-layout');
    expect(cluster?.surfaceOpts).toEqual({ clusterBy: 'kind' });
  });
});
