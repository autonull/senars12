import type { Episode } from '@senars/types/episodic-memory';
import { atom } from '@senars/terms/index';
import {
  createCapabilitiesAnalyzerView,
  createConceptGraphView,
} from '@senars/memory/fold-views';
import { describe, expect, it } from 'vitest';

const episode = (context: string[], capabilities: string[]): Episode => ({
  timestamp: 1,
  type: 'input',
  content: '',
  context,
  metadata: { capabilities },
});

describe('fold-views analyzer state', () => {
  it('keeps mutable analyzer data isolated between views and definitions', async () => {
    const first = createCapabilitiesAnalyzerView(() => [episode([], ['alpha'])]);
    const second = createCapabilitiesAnalyzerView(() => [episode([], ['beta', 'beta'])]);

    await first.refresh();
    await second.refresh();

    expect(first.getAggregated().capabilityUsage.get('alpha')).toBe(1);
    expect(first.getAggregated().capabilityUsage.has('beta')).toBe(false);
    expect(second.getAggregated().capabilityUsage.get('beta')).toBe(2);
    expect(second.getAggregated().capabilityUsage.has('alpha')).toBe(false);

    first.evict();
    expect(first.getAggregated().capabilityUsage.size).toBe(0);
    expect(second.getAggregated().capabilityUsage.get('beta')).toBe(2);
  });

  it('returns fresh empty analyzer data per analysis', () => {
    const view = createCapabilitiesAnalyzerView(() => []);
    const a = view.analyzeEpisode();
    a.capabilityUsage.set('leaked', 1);

    expect(view.analyzeEpisode().capabilityUsage.has('leaked')).toBe(false);
  });
});

describe('fold-views concept graph', () => {
  it('keys edges by source and target and preserves both endpoints', async () => {
    const log = [
      episode(['A', 'B'], []),
      episode(['C', 'B'], []),
      episode(['B', 'D'], []),
    ];
    const view = createConceptGraphView(() => log);
    await view.refresh();

    const data = view.getData();
    expect(data.edges).toHaveLength(3);
    const aToB = data.edges.find(
      (e) => e.sourceTerm?.toString() === 'A' && e.targetTerm.toString() === 'B'
    );
    const cToB = data.edges.find(
      (e) => e.sourceTerm?.toString() === 'C' && e.targetTerm.toString() === 'B'
    );
    expect(aToB).toBeDefined();
    expect(cToB).toBeDefined();
    expect(aToB?.evidenceCount).toBe(1);
    expect(cToB?.evidenceCount).toBe(1);

    const fromA = view.neighbors(atom('A'), 1);
    expect(fromA.map((e) => `${e.sourceTerm?.toString()}->${e.targetTerm.toString()}`)).toEqual([
      'A->B',
    ]);

    const depthTwo = view.neighbors(atom('A'), 2);
    expect(depthTwo.map((e) => `${e.sourceTerm?.toString()}->${e.targetTerm.toString()}`)).toEqual([
      'A->B',
      'B->D',
    ]);

    expect(view.subgraph([atom('A')])).toHaveLength(1);
    expect(view.subgraph([atom('B')])).toHaveLength(3);
  });
});
