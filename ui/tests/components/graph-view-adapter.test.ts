import { describe, expect, it } from 'vitest';
import {
  effectiveEncoding,
  type GraphViewEdge,
  type GraphViewNode,
  type GraphViewSpec,
} from '../../src/client/core/graph-view-spec';
import { edgeVisual, nodeVisual, toColorNumber } from '../../src/client/spacegraph/graph-encoding';
import { graphEncodingLegend } from '../../src/client/spacegraph/graph-legend';
import { SpaceGraphViewAdapter } from '../../src/client/spacegraph/graph-view-adapter';
import '../../src/client/spacegraph/visualizations/treemap';
import '../../src/client/spacegraph/visualizations/bubble';

type FakeMaterial = {
  color: { value: unknown; set(value: unknown): void };
  opacity: number;
  transparent: boolean;
  needsUpdate: boolean;
};

const material = (): FakeMaterial => {
  const state = { value: undefined as unknown };
  return {
    color: {
      get value() {
        return state.value;
      },
      set(value: unknown) {
        state.value = value;
      },
    },
    opacity: 1,
    transparent: false,
    needsUpdate: false,
  };
};

type FakeNode = {
  id: string;
  label: string;
  data: Record<string, unknown>;
  object: { material: FakeMaterial; scale: { value: number; setScalar(value: number): void } };
  domElement?: HTMLElement;
};

type FakeEdge = {
  id: string;
  source: { id: string };
  target: { id: string };
  data: Record<string, unknown>;
  width: number;
  color?: unknown;
  object: { material: { opacity: number; needsUpdate: boolean; color: { set(value: unknown): void } } };
  setColor(value: unknown): void;
};

const createNode = (id: string, label: string, data: Record<string, unknown> = {}): FakeNode => {
  const scale = {
    value: 1,
    setScalar(value: number) {
      scale.value = value;
    },
  };
  return { id, label, data: { ...data }, object: { material: material(), scale } };
};

const applyNodeData = (node: FakeNode, data: Record<string, unknown>): void => {
  node.data = { ...node.data, ...data };
  if (data.color !== undefined) node.object.material.color.set(data.color);
  if (typeof data.opacity === 'number') node.object.material.opacity = data.opacity;
};

const applyEdgeData = (edge: FakeEdge, data: Record<string, unknown>): void => {
  edge.data = { ...edge.data, ...data };
  if (data.color !== undefined) {
    edge.color = data.color;
    edge.setColor(data.color);
  }
  if (typeof data.thickness === 'number') edge.width = data.thickness;
  if (typeof data.opacity === 'number') edge.object.material.opacity = data.opacity;
};

const createGraph = () => {
  const nodes = new Map<string, FakeNode>();
  const edges = new Map<string, FakeEdge>();
  const selected = new Set<string>();
  const calls = { addedNodes: [] as string[], updatedNodes: [] as string[], updatedEdges: [] as string[] };
  const sg = {
    options: { theme: {} },
    graph: { nodes, edges },
    selection: { clear: () => selected.clear() },
    select: (id: string) => selected.add(id),
    getNode: (id: string) => nodes.get(id),
    getEdge: (id: string) => edges.get(id),
    requestFrame: () => {},
    addNode: (spec: { id: string; label: string; data?: Record<string, unknown> }) => {
      calls.addedNodes.push(spec.id);
      const node = createNode(spec.id, spec.label, spec.data);
      applyNodeData(node, spec.data ?? {});
      nodes.set(spec.id, node);
    },
    addEdge: (spec: { id: string; source: string; target: string; data?: Record<string, unknown> }) => {
      const edge: FakeEdge = {
        id: spec.id,
        source: { id: spec.source },
        target: { id: spec.target },
        data: {},
        width: 1.5,
        object: {
          material: {
            opacity: 1,
            needsUpdate: false,
            color: { set() {} },
          },
        },
        setColor(value: unknown) {
          edge.color = value;
        },
      };
      applyEdgeData(edge, spec.data ?? {});
      edges.set(spec.id, edge);
    },
    update: (spec: {
      nodes?: { id: string; label?: string; data?: Record<string, unknown> }[];
      edges?: { id: string; data?: Record<string, unknown> }[];
    }) => {
      for (const update of spec.nodes ?? []) {
        calls.updatedNodes.push(update.id);
        const node = nodes.get(update.id);
        if (!node) continue;
        if (update.label !== undefined) node.label = update.label;
        applyNodeData(node, update.data ?? {});
      }
      for (const update of spec.edges ?? []) {
        calls.updatedEdges.push(update.id);
        const edge = edges.get(update.id);
        if (!edge) continue;
        applyEdgeData(edge, update.data ?? {});
      }
    },
    removeNode: (id: string) => nodes.delete(id),
    removeEdge: (id: string) => edges.delete(id),
  };
  return { sg, nodes, edges, selected, calls };
};

const node = (id: string, overrides: Partial<GraphViewNode> = {}): GraphViewNode => ({
  id,
  label: id,
  kind: 'concept',
  priority: 0.5,
  confidence: 0.5,
  ...overrides,
});

const edge = (id: string, source: string, target: string, overrides: Partial<GraphViewEdge> = {}): GraphViewEdge => ({
  id,
  source,
  target,
  type: 'supports',
  data: { confidence: 0.5, weight: 0.5 },
  ...overrides,
});

const specOf = (
  dimension: '2d' | '3d',
  nodes: readonly GraphViewNode[],
  edges: readonly GraphViewEdge[],
  encoding: GraphViewSpec['encoding'] = {},
  overrides: Partial<GraphViewSpec> = {}
): GraphViewSpec => ({
  id: 'adapter-test',
  dimension,
  nodes,
  edges,
  lens: 'belief',
  layer: 'both',
  filter: 'all',
  capabilityFilter: 'all',
  visualization: 'network',
  source: 'test',
  encoding: effectiveEncoding('network', encoding),
  metrics: ['priority', 'confidence', 'frequency'],
  selection: [],
  layout: 'cose',
  labels: { maxChars: 30, htmlBudget: 1000, showLabels: true },
  chrome: { minimap: true, turnMap: true, popovers: true, contextMenu: true, legend: true, toolbar: true },
  interaction: { keyboard: true, touch: true, accessibleFallback: true },
  ...overrides,
});

const apply = (adapter: SpaceGraphViewAdapter, sg: unknown, spec: GraphViewSpec): void => {
  (adapter as unknown as { applySpec(sg: unknown, spec: GraphViewSpec): void }).applySpec(sg, spec);
};

describe('graph view adapter encoding', () => {
  for (const dimension of ['2d', '3d'] as const) {
    it(`applies and updates node shape, size, color and opacity in ${dimension}`, () => {
      const adapter = new SpaceGraphViewAdapter(dimension);
      const { sg, nodes, calls } = createGraph();
      const encoding: GraphViewSpec['encoding'] = {
        size: { metric: 'priority', range: [10, 50] },
        color: { metric: 'kind', scale: 'categorical' },
        opacity: { metric: 'confidence' },
      };
      const first = specOf(dimension, [node('a', { kind: 'concept', priority: 0.2, confidence: 0.4 })], [], encoding);
      apply(adapter, sg, first);
      const live = nodes.get('a')!;
      expect(calls.addedNodes).toContain('a');
      expect(live.data.shape).toBe('sphere');
      expect(live.data.size).toBeCloseTo(18);
      const firstVisual = nodeVisual(first.nodes[0]!, first.encoding);
      expect(live.data.opacity).toBeCloseTo(firstVisual.opacity);
      expect(live.object.material.opacity).toBeCloseTo(firstVisual.opacity);

      const second = specOf(
        dimension,
        [node('a', { kind: 'contradiction', priority: 0.9, confidence: 0.1, isContradiction: true })],
        [],
        {
          ...encoding,
          size: { metric: 'confidence', range: [10, 50] },
          color: { metric: 'confidence', scale: 'sequential' },
        }
      );
      apply(adapter, sg, second);
      expect(calls.updatedNodes).toContain('a');
      expect(live.data.shape).toBe('box');
      expect(live.data.geometryFamily).toBe('box');
      expect(live.data.size).toBeCloseTo(14);
      expect(live.object.material.opacity).toBeCloseTo(
        nodeVisual(second.nodes[0]!, second.encoding).opacity
      );
    });
  }

  it('updates edge color, width and opacity beyond creation and keeps workspace edges encoded', () => {
    const adapter = new SpaceGraphViewAdapter('2d');
    const { sg, edges } = createGraph();
    const encoding: GraphViewSpec['encoding'] = {
      edgeColor: { metric: 'type', scale: 'categorical' },
      edgeWidth: { metric: 'type' },
      edgeOpacity: { metric: 'confidence' },
    };
    const nodes = [node('a'), node('b')];
    const first = specOf('2d', nodes, [edge('ab', 'a', 'b', { type: 'supports', data: { confidence: 0.2 } })], encoding);
    apply(adapter, sg, first);
    const live = edges.get('ab')!;
    const expectedFirst = edgeVisual(first.edges[0]!, first.encoding);
    expect(live.data.color).toBe(toColorNumber(expectedFirst.color));
    expect(live.data.thickness).toBe(expectedFirst.width);
    expect(live.data.opacity).toBeCloseTo(expectedFirst.opacity);

    const second = specOf(
      '2d',
      nodes,
      [edge('ab', 'a', 'b', { type: 'derivation', data: { confidence: 0.9 } })],
      { ...encoding, edgeColor: { metric: 'confidence', scale: 'sequential' }, edgeWidth: { metric: 'confidence' } }
    );
    apply(adapter, sg, second);
    const expectedSecond = edgeVisual(second.edges[0]!, second.encoding);
    expect(live.data.color).toBe(toColorNumber(expectedSecond.color));
    expect(live.data.thickness).toBeCloseTo(expectedSecond.width);
    expect(live.data.opacity).toBeCloseTo(expectedSecond.opacity);

    const workspace = specOf(
      '2d',
      nodes,
      [edge('ws', 'a', 'b', { workspace: true, type: 'supports', data: { confidence: 0.8 } })],
      encoding
    );
    apply(adapter, sg, workspace);
    const wsEdge = edges.get('ws')!;
    const expectedWorkspace = edgeVisual(workspace.edges[0]!, workspace.encoding);
    expect(wsEdge.data.color).toBe(toColorNumber(expectedWorkspace.color));
    expect(wsEdge.data.thickness).toBe(expectedWorkspace.width);
    expect(wsEdge.data.opacity).toBeCloseTo(expectedWorkspace.opacity);
  });

  it('lets focus dim nodes/edges while keeping selection, and restores encoding when focus clears', () => {
    const adapter = new SpaceGraphViewAdapter('2d');
    const { sg, nodes, edges, selected } = createGraph();
    const encoding: GraphViewSpec['encoding'] = {
      opacity: { metric: 'confidence' },
      edgeOpacity: { metric: 'confidence' },
    };
    const nodesSpec = [node('a', { confidence: 1 }), node('b', { confidence: 0.5 }), node('c', { confidence: 0.1 })];
    const edgesSpec = [
      edge('ab', 'a', 'b', { data: { confidence: 0.5 } }),
      edge('bc', 'b', 'c', { data: { confidence: 0.5 } }),
    ];
    const focused = specOf('2d', nodesSpec, edgesSpec, encoding, { focusId: 'a', selection: ['b'] });
    apply(adapter, sg, focused);
    expect([...selected]).toEqual(['b']);
    expect(nodes.get('a')!.object.material.opacity).toBe(1);
    expect(nodes.get('b')!.object.material.opacity).toBe(0.85);
    expect(nodes.get('c')!.object.material.opacity).toBe(0.35);
    expect(edges.get('ab')!.object.material.opacity).toBe(0.85);
    expect(edges.get('bc')!.object.material.opacity).toBe(0.25);

    const unfocused = specOf('2d', nodesSpec, edgesSpec, encoding, { focusId: null, selection: ['a'] });
    apply(adapter, sg, unfocused);
    expect([...selected]).toEqual(['a']);
    expect(nodes.get('a')!.object.material.opacity).toBeCloseTo(
      nodeVisual(unfocused.nodes[0]!, unfocused.encoding).opacity
    );
    expect(nodes.get('b')!.object.material.opacity).toBeCloseTo(
      nodeVisual(unfocused.nodes[1]!, unfocused.encoding).opacity
    );
    expect(nodes.get('c')!.object.material.opacity).toBeCloseTo(
      nodeVisual(unfocused.nodes[2]!, unfocused.encoding).opacity
    );
    expect(edges.get('bc')!.object.material.opacity).toBeCloseTo(
      edgeVisual(unfocused.edges[1]!, unfocused.encoding).opacity
    );
  });
});

describe('graph encoding defaults', () => {
  it('resolves complete default encodings for every registered visualization', () => {
    for (const visualization of ['network', 'treemap', 'bubble']) {
      const encoding = effectiveEncoding(visualization, {});
      expect(encoding.size?.metric, visualization).toBeTruthy();
      expect(encoding.color?.metric, visualization).toBeTruthy();
    }
    const network = effectiveEncoding('network', {});
    expect(network.edgeColor?.metric).toBe('type');
    expect(network.edgeWidth?.metric).toBe('type');
    expect(network.edgeOpacity?.metric).toBe('confidence');
  });
});

describe('graph label budget', () => {
  it('caps rendered labels at the spec budget while preserving the full data label', () => {
    const adapter = new SpaceGraphViewAdapter('2d');
    const { sg, nodes } = createGraph();
    const full = 'a-very-long-concept-label-that-would-overflow-a-phone';
    const spec = specOf('2d', [node('a', { label: full })], [], {}, {
      labels: { maxChars: 12, htmlBudget: 1000, showLabels: true },
    });
    apply(adapter, sg, spec);
    expect(nodes.get('a')?.label).toBe(`${full.slice(0, 11)}…`);
    expect(nodes.get('a')?.data.label).toBe(full);
  });
});

describe('graph encoding legend', () => {
  it('describes network node and edge encodings truthfully', () => {
    const spec = specOf(
      '2d',
      [node('a')],
      [edge('ab', 'a', 'b')],
      {
        size: { metric: 'priority', range: [16, 52] },
        color: { metric: 'kind', scale: 'categorical' },
        opacity: { metric: 'confidence' },
        edgeColor: { metric: 'type', scale: 'categorical' },
        edgeWidth: { metric: 'weight' },
        edgeOpacity: { metric: 'confidence' },
      }
    );
    const legend = graphEncodingLegend(spec);
    expect(legend.title).toContain('priority size');
    expect(legend.title).toContain('kind color (categorical)');
    expect(legend.rows.join(' ')).toContain('Opacity: confidence');
    expect(legend.rows.join(' ')).toContain('Edges: type color (categorical)');
    expect(legend.rows.join(' ')).toContain('weight width');
    expect(legend.unknown).toBe(true);
    expect(legend.showScale).toBe(false);
  });

  it('describes flat categorical color and hides the unknown key when no metric can be unknown', () => {
    const flatSpec = specOf(
      '2d',
      [node('a')],
      [],
      {},
      { visualization: 'treemap' }
    );
    const flat = {
      ...flatSpec,
      encoding: effectiveEncoding('treemap', {
        size: { metric: 'degree' },
        color: { metric: 'kind', scale: 'categorical' },
        opacity: { metric: 'none' },
      }),
    };
    const legend = graphEncodingLegend(flat);
    expect(legend.title).toBe('degree size · kind color (categorical)');
    expect(legend.rows).toEqual([]);
    expect(legend.unknown).toBe(false);
  });
});
