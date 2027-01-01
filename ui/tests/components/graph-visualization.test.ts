import { afterEach, describe, expect, it } from 'vitest';
import {
  BUILTIN_GRAPH_SOURCES,
  getGraphSource,
  listGraphSources,
  resolveSourceId,
} from '../../src/client/core/graph-source';
import {
  applyGraphModifiers,
  BUILTIN_GRAPH_MODIFIERS,
  listGraphModifiers,
} from '../../src/client/core/graph-modifiers';
import { listGraphWidgets } from '../../src/client/core/graph-widgets';
import { buildGraphViewSpec } from '../../src/client/spacegraph/graph-view-model';
import { disposeViewScope, getViewScope, viewScopesSnapshot } from '../../src/client/core/view-scope';
import { parseUrlState, serializeUrlState } from '../../src/client/core/workspace-address';
import { $knowledgeClaims } from '../../src/client/core/store';
import { TreemapAdapter } from '../../src/client/spacegraph/visualizations/treemap';
import { BubbleAdapter } from '../../src/client/spacegraph/visualizations/bubble';
import {
  effectiveEncoding,
  listGraphVisualizations,
  registerGraphVisualization,
} from '../../src/client/core/graph-view-spec';
import { edgeColor, edgeWidth, nodeColor, nodeSize } from '../../src/client/spacegraph/graph-encoding';
import '../../src/client/spacegraph/graph-view-adapter';

const VIEW_ID = 'graph-viz-test';

afterEach(() => {
  disposeViewScope(VIEW_ID);
  $knowledgeClaims.set([]);
});

describe('graph data sources and modifiers', () => {
  it('registers built-in sources and resolves auto from the legacy layer', () => {
    for (const id of [
      'reasoning:beliefs',
      'reasoning:goals',
      'reasoning:contradictions',
      'reasoning:all',
      'workspace:conversation',
      'workspace:blocks',
      'knowledge:claims',
      'trace:events',
    ]) {
      expect(listGraphSources().some((source) => source.id === id), id).toBe(true);
      expect(getGraphSource(id)).toBeDefined();
    }
    expect(BUILTIN_GRAPH_SOURCES.length).toBeGreaterThan(0);
    expect(resolveSourceId('auto', 'conversation')).toBe('workspace:conversation');
    expect(resolveSourceId('knowledge:claims', 'concepts')).toBe('knowledge:claims');
  });

  it('projects knowledge claims with raw confidence metrics', () => {
    $knowledgeClaims.set([
      { term: '(a --> b)', truth: { f: 0.9, c: 0.7 }, evidenceCount: 3, sources: [], derivations: ['d1'], related: [], contradictions: [] },
      { term: '(c --> d)', truth: undefined, evidenceCount: 0, sources: [], derivations: [], related: [], contradictions: [] },
    ]);
    const scope = getViewScope(VIEW_ID, { source: 'knowledge:claims', visualization: 'treemap' });
    const spec = buildGraphViewSpec('2d', 'graph', scope);
    expect(spec.source).toBe('knowledge:claims');
    expect(spec.visualization).toBe('treemap');
    const known = spec.nodes.find((node) => node.id === '(a --> b)')!;
    const unknown = spec.nodes.find((node) => node.id === '(c --> d)')!;
    expect(known.confidence).toBe(0.7);
    expect(unknown.confidence).toBeUndefined();
    expect((known.data as { metrics: { confidence: number } }).metrics.confidence).toBe(0.7);
  });

  it('applies stackable modifiers: threshold hides low confidence but keeps unknown', () => {
    const modifiers = BUILTIN_GRAPH_MODIFIERS.map((modifier) => modifier.id);
    expect(modifiers).toContain('lens');
    expect(modifiers).toContain('filter');
    expect(modifiers).toContain('confidence');
    expect(modifiers).toContain('ego');
    expect(listGraphModifiers().length).toBeGreaterThan(0);
    const ctx: any = {
      get: {
        engineNodes: () => new Map(),
        engineEdges: () => new Map(),
        workspace: () => ({ nodes: new Map(), edges: new Map() }),
        workspacePositions: () => new Map(),
        folded: () => new Set(),
        claims: () => [],
        cognitiveEvents: () => [],
      },
      lens: 'belief',
      layer: 'concepts',
      filter: null,
      capabilityFilter: 'all',
      selection: [],
    };
    const dataset = {
      nodes: [
        { id: 'low', label: 'low', confidence: 0.2, visible: true },
        { id: 'high', label: 'high', confidence: 0.9, visible: true },
        { id: 'unknown', label: 'unknown', visible: true },
      ],
      edges: [],
      metrics: ['confidence'],
      provenance: [],
    };
    const applied = applyGraphModifiers(
      dataset,
      [{ id: 'confidence', params: { threshold: 0.5 } }],
      ctx
    );
    expect(applied.nodes.find((node) => node.id === 'low')?.visible).toBe(false);
    expect(applied.nodes.find((node) => node.id === 'high')?.visible).toBe(true);
    expect(applied.nodes.find((node) => node.id === 'unknown')?.visible).toBe(true);
  });

  it('registers widgets for primary and settings slots', () => {
    expect(listGraphWidgets('toolbar-primary').map((widget) => widget.id)).toEqual(
      expect.arrayContaining(['source', 'visualization', 'layout'])
    );
    expect(listGraphWidgets('settings').map((widget) => widget.id)).toEqual(
      expect.arrayContaining([
        'encoding-size',
        'encoding-color',
        'encoding-opacity',
        'encoding-edge-color',
        'encoding-edge-width',
        'encoding-edge-opacity',
        'modifier-contradiction-neighborhood',
      ])
    );
  });

  it('encodes node kind, priority, confidence and edge type as configurable visuals', () => {
    const encoding = effectiveEncoding('network', {});
    expect(encoding.size?.metric).toBe('priority');
    expect(encoding.color?.metric).toBe('kind');
    expect(encoding.opacity?.metric).toBe('confidence');
    expect(encoding.edgeColor?.metric).toBe('type');
    expect(encoding.edgeOpacity?.metric).toBe('confidence');

    const concept = {
      id: 'c1',
      label: 'c1',
      kind: 'concept',
      priority: 0.9,
      confidence: 0.8,
      isContradiction: false,
    } as const;
    const goal = { ...concept, id: 'g1', kind: 'goal', priority: 0.2 } as const;
    const contradiction = { ...concept, id: 'x1', isContradiction: true } as const;
    expect(nodeColor(concept, encoding.color)).not.toBe(nodeColor(goal, encoding.color));
    expect(nodeColor(contradiction, encoding.color)).not.toBe(nodeColor(concept, encoding.color));
    expect(nodeSize(concept, encoding.size)).toBeGreaterThan(nodeSize(goal, encoding.size));

    const derived = {
      id: 'e1',
      source: 'a',
      target: 'b',
      type: 'derivation',
      data: { confidence: 0.9 },
    } as const;
    const plain = { ...derived, id: 'e2', type: 'link' } as const;
    expect(edgeColor(derived, encoding.edgeColor)).not.toBe(edgeColor(plain, encoding.edgeColor));
    expect(edgeWidth(derived, encoding.edgeWidth)).toBeGreaterThan(
      edgeWidth(plain, encoding.edgeWidth)
    );
  });

  it('hides the network layout control for non-network visualizations', () => {
    const layout = listGraphWidgets('toolbar-primary').find((widget) => widget.id === 'layout')!;
    const ctx = { scope: {} as never, source: 'knowledge:claims', scoped: true };
    expect(layout.appliesTo?.({ ...ctx, visualization: 'network' })).toBe(true);
    expect(layout.appliesTo?.({ ...ctx, visualization: 'treemap' })).toBe(false);
    expect(layout.appliesTo?.({ ...ctx, visualization: 'bubble' })).toBe(false);
  });
});

describe('graph visualization strategies', () => {
  it('renders deterministic treemap/bubble tiles and treats unknown confidence honestly', async () => {
    registerGraphVisualization({
      id: 'test-network',
      label: 'Test Network',
      dimension: 'any',
      capabilities: [],
      createAdapter: () => new TreemapAdapter('2d'),
    });
    expect(listGraphVisualizations().some((v) => v.id === 'test-network')).toBe(true);

    $knowledgeClaims.set([
      { term: 'known', truth: { f: 0.8, c: 0.9 }, evidenceCount: 1, sources: [], derivations: [], related: [], contradictions: [] },
      { term: 'unknown', truth: undefined, evidenceCount: 0, sources: [], derivations: [], related: [], contradictions: [] },
    ]);
    const scope = getViewScope(VIEW_ID, {
      source: 'knowledge:claims',
      visualization: 'treemap',
      encoding: { size: { metric: 'confidence' }, color: { metric: 'confidence', scale: 'sequential' } },
    });
    const spec = buildGraphViewSpec('2d', 'graph', scope);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const adapter = new TreemapAdapter('2d');
    await adapter.mount(host);
    adapter.update(spec);
    const nodes = adapter.screenNodes();
    expect(nodes.map((node) => node.id)).toEqual(expect.arrayContaining(['known', 'unknown']));
    expect(nodes.every((node) => node.w > 0 && node.h > 0)).toBe(true);
    const events: string[] = [];
    adapter.subscribe((event) => {
      if (event.type === 'node-click') events.push(event.id);
    });
    const unknownGroup = host.querySelector('[data-node-id="unknown"]') as SVGElement;
    expect(unknownGroup.getAttribute('aria-label')).toContain('unknown');
    unknownGroup.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(events).toContain('unknown');
    adapter.dispose();
    host.remove();

    const bubbleHost = document.createElement('div');
    document.body.appendChild(bubbleHost);
    const bubble = new BubbleAdapter('2d');
    await bubble.mount(bubbleHost);
    bubble.update(spec);
    expect(bubble.screenNodes().length).toBe(2);
    bubble.dispose();
    bubbleHost.remove();
  });

  it('serializes source, modifiers, visualization and encoding per view', () => {
    const scope = getViewScope(VIEW_ID, {
      source: 'knowledge:claims',
      visualization: 'bubble',
      encoding: { size: { metric: 'confidence' }, color: { metric: 'frequency', scale: 'truth' } },
    });
    scope.modifiers.set([{ id: 'confidence', params: { threshold: 0.6 } }]);
    const hash = serializeUrlState({ lens: 'belief', views: viewScopesSnapshot() });
    const parsed = parseUrlState(`#${hash}`);
    expect(parsed.state.views?.[VIEW_ID]).toMatchObject({
      source: 'knowledge:claims',
      visualization: 'bubble',
      modifiers: [{ id: 'confidence', params: { threshold: 0.6 } }],
      encoding: {
        size: { metric: 'confidence' },
        color: { metric: 'frequency', scale: 'truth' },
      },
    });
  });
});
