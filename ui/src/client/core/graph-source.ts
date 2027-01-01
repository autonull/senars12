/**
 * Graph data sources (TODO36 §5.1): named, pure projections of the one
 * substrate into a normalized dataset. Sources carry raw metrics — never
 * pre-rendered colors — so modifiers and visualizations can share one model.
 */
import type { Delta } from '../modulation/types';
import type { ChannelValue } from '../modulation/types';
import type { GraphLayer } from './graph-layer-defs';

export type GraphMetricValue = number | boolean | undefined;

export interface GraphDatasetNode {
  readonly id: string;
  readonly label: string;
  readonly term?: string;
  readonly nodeType?: string;
  readonly kind?: string;
  readonly role?: string;
  readonly status?: string;
  readonly workspace?: boolean;
  readonly folded?: boolean;
  readonly parent?: string;
  readonly visible?: boolean;
  readonly priority?: number;
  readonly confidence?: number;
  readonly isContradiction?: boolean;
  readonly capabilities?: readonly string[];
  readonly position?: readonly [number, number, number];
  readonly channels?: Readonly<Partial<Record<string, ChannelValue>>>;
  readonly metrics?: Readonly<Record<string, GraphMetricValue>>;
  readonly data?: Readonly<Record<string, unknown>>;
}

export interface GraphDatasetEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly type?: string;
  readonly label?: string;
  readonly workspace?: boolean;
  readonly visible?: boolean;
  readonly channels?: Readonly<Partial<Record<string, ChannelValue>>>;
  readonly data?: Readonly<Record<string, unknown>>;
}

export interface GraphDataset {
  readonly nodes: readonly GraphDatasetNode[];
  readonly edges: readonly GraphDatasetEdge[];
  readonly metrics: readonly string[];
  readonly provenance: readonly string[];
  /** Optional lens/layer/filter context carried for modifiers. */
  readonly layer?: GraphLayer;
  readonly delta?: Delta;
}

export interface GraphSourceContext {
  readonly get: {
    readonly engineNodes: () => Map<string, unknown>;
    readonly engineEdges: () => Map<string, unknown>;
    readonly workspace: () => {
      nodes: Map<string, any>;
      edges: Map<string, any>;
    };
    readonly workspacePositions: () => Map<string, { x: number; y: number }>;
    readonly folded: () => ReadonlySet<string>;
    readonly claims: () => readonly any[];
    readonly cognitiveEvents: () => readonly any[];
  };
  readonly lens: string;
  readonly layer: string;
  readonly filter: string | null;
  readonly capabilityFilter: string;
  readonly selection: readonly string[];
  readonly focusId?: string | null;
  readonly selectedId?: string | null;
  readonly delta?: Delta;
}

export interface GraphSourceDescriptor {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly capability?: string;
  resolve(ctx: GraphSourceContext): GraphDataset;
}

const edgeKeyOf = (ed: Record<string, unknown>): string =>
  `${String(ed.source ?? '')}->${String(ed.target ?? '')}`;

const foldedHidden = (
  workspace: { nodes: Map<string, any> },
  folded: ReadonlySet<string>
): Set<string> => {
  const hidden = new Set<string>();
  const parents = new Map<string, string | undefined>();
  for (const node of workspace.nodes.values()) parents.set(node.id, node.parent);
  for (const node of workspace.nodes.values()) {
    let parent = node.parent;
    while (parent) {
      if (folded.has(parent)) {
        hidden.add(node.id);
        break;
      }
      parent = parents.get(parent);
    }
  }
  return hidden;
};

const nodeKind = (nd: Record<string, any>): string => {
  if (typeof nd.kind === 'string' && nd.kind) return nd.kind;
  if (nd.isContradiction === true) return 'contradiction';
  if (nd.nodeType === 'metta:atom' || nd.nodeType === 'metta:skill') {
    return nd.nodeType === 'metta:skill' ? 'metta-skill' : 'metta-atom';
  }
  if (nd.punctuation === '?') return 'question';
  if (nd.punctuation === '!') return 'goal';
  if (nd.goalRelevance !== undefined) return 'goal';
  if (typeof nd.rule === 'string' && nd.rule) return 'derived';
  return 'concept';
};

const engineNodes = (ctx: GraphSourceContext): GraphDatasetNode[] => {
  const nodes: GraphDatasetNode[] = [];
  for (const [nodeId, raw] of ctx.get.engineNodes()) {
    const nd = raw as Record<string, any>;
    const data = nd as unknown as Record<string, unknown>;
    const layout = data.layout as { x?: number; y?: number; z?: number } | undefined;
    const position: [number, number, number] | undefined =
      layout && (layout.x !== undefined || layout.y !== undefined)
        ? [Number(layout.x ?? 0), Number(layout.y ?? 0), Number(layout.z ?? 0)]
        : undefined;
    const truth = data.truth as { frequency?: number; confidence?: number; evidence?: number } | undefined;
    nodes.push({
      id: nodeId,
      label: typeof nd.label === 'string' ? nd.label : (nd.term ?? nodeId),
      term: nd.term,
      nodeType: nd.nodeType,
      kind: nodeKind(nd),
      visible: true,
      priority: nd.priority,
      confidence: nd.confidence,
      isContradiction: nd.isContradiction,
      capabilities: nd.capabilities,
      position,
      metrics: {
        frequency: typeof truth?.frequency === 'number' ? truth.frequency : undefined,
        confidence: nd.confidence,
        priority: nd.priority,
        goalRelevance: typeof nd.goalRelevance === 'number' ? nd.goalRelevance : undefined,
        evidenceCount: typeof truth?.evidence === 'number' ? truth.evidence : undefined,
        contradiction: nd.isContradiction === true,
      },
      data,
    });
  }
  return nodes;
};

const engineEdges = (ctx: GraphSourceContext): GraphDatasetEdge[] =>
  [...ctx.get.engineEdges()].map(([key, raw]) => {
    const ed = raw as Record<string, unknown>;
    const source = String(ed.source ?? '');
    const target = String(ed.target ?? '');
    const data = ed as Record<string, unknown>;
    return {
      id: edgeKeyOf({ source, target }) || key,
      source,
      target,
      type: ed.type as string | undefined,
      label: typeof data.label === 'string' ? data.label : undefined,
      visible: true,
      data,
    };
  });

const workspaceNodes = (ctx: GraphSourceContext, conversation = false): GraphDatasetNode[] => {
  const workspace = ctx.get.workspace();
  const folded = ctx.get.folded();
  const hidden = foldedHidden(workspace, folded);
  const positions = ctx.get.workspacePositions();
  const nodes: GraphDatasetNode[] = [];
  for (const [nodeId, nd] of workspace.nodes) {
    if (conversation && nd.kind !== 'claim') continue;
    const position = positions.get(nodeId);
    nodes.push({
      id: nodeId,
      label: nd.label,
      term: nd.term,
      nodeType: nd.nodeType,
      kind: nd.kind,
      role: nd.role,
      status: nd.status,
      workspace: !conversation,
      folded: folded.has(nodeId),
      parent: nd.parent,
      visible: !hidden.has(nodeId),
      priority: 0.5,
      confidence: typeof nd.data?.confidence === 'number' ? nd.data.confidence : undefined,
      isContradiction: false,
      position: conversation || !position ? undefined : [position.x, position.y, 0],
      metrics: {
        confidence: typeof nd.data?.confidence === 'number' ? nd.data.confidence : undefined,
        contradiction: false,
      },
      data: { ...nd, folded: folded.has(nodeId), graphNode: conversation },
    });
  }
  return nodes;
};

const workspaceEdges = (ctx: GraphSourceContext, conversation = false): GraphDatasetEdge[] => {
  const workspace = ctx.get.workspace();
  const out: GraphDatasetEdge[] = [];
  for (const [edgeId, ed] of workspace.edges) {
    if (
      conversation &&
      (!String(ed.source).startsWith('claim:') || !String(ed.target).startsWith('claim:'))
    )
      continue;
    out.push({
      id: edgeId,
      source: ed.source,
      target: ed.target,
      type: ed.type,
      label: ed.label,
      workspace: !conversation,
      visible: true,
      data: { ...ed, workspace: !conversation },
    });
  }
  return out;
};

const withVisibleEdges = (
  nodes: readonly GraphDatasetNode[],
  edges: readonly GraphDatasetEdge[]
): GraphDatasetEdge[] => {
  const visible = new Set(nodes.filter((node) => node.visible !== false).map((node) => node.id));
  return edges.map((edge) => ({
    ...edge,
    visible: edge.visible !== false && visible.has(edge.source) && visible.has(edge.target),
  }));
};

const dataset = (
  nodes: readonly GraphDatasetNode[],
  edges: readonly GraphDatasetEdge[],
  provenance: readonly string[],
  layer?: GraphLayer,
  delta?: Delta
): GraphDataset => ({
  nodes,
  edges: withVisibleEdges(nodes, edges),
  metrics: ['frequency', 'confidence', 'priority', 'evidenceCount', 'derivationCount', 'contradiction'],
  provenance,
  layer,
  delta,
});

const ReasoningAll: GraphSourceDescriptor = {
  id: 'reasoning:all',
  label: 'Reasoning',
  description: 'Every concept and relation in the reasoning substrate.',
  capability: 'reasoning',
  resolve: (ctx) => dataset(engineNodes(ctx), engineEdges(ctx), ['reasoning:all']),
};

const ReasoningBeliefs: GraphSourceDescriptor = {
  id: 'reasoning:beliefs',
  label: 'Beliefs',
  description: 'Non-contradictory beliefs in the reasoning substrate.',
  capability: 'reasoning',
  resolve: (ctx) =>
    dataset(
      engineNodes(ctx).filter((node) => !node.isContradiction),
      engineEdges(ctx),
      ['reasoning:beliefs']
    ),
};

const ReasoningGoals: GraphSourceDescriptor = {
  id: 'reasoning:goals',
  label: 'Goals',
  description: 'Goal-kind concepts and their relations.',
  capability: 'reasoning',
  resolve: (ctx) => {
    const nodes = engineNodes(ctx).filter(
      (node) =>
        node.kind === 'goal' ||
        (Array.isArray(node.capabilities) && node.capabilities.includes('goal'))
    );
    return dataset(nodes, engineEdges(ctx), ['reasoning:goals']);
  },
};

const ReasoningContradictions: GraphSourceDescriptor = {
  id: 'reasoning:contradictions',
  label: 'Contradictions',
  description: 'Concepts currently flagged as contradictory.',
  capability: 'reasoning',
  resolve: (ctx) =>
    dataset(
      engineNodes(ctx).filter((node) => node.isContradiction === true),
      engineEdges(ctx),
      ['reasoning:contradictions']
    ),
};

const WorkspaceConversation: GraphSourceDescriptor = {
  id: 'workspace:conversation',
  label: 'Conversation',
  description: 'Claims as native nodes linked by derived-from relations.',
  resolve: (ctx) =>
    dataset(workspaceNodes(ctx, true), workspaceEdges(ctx, true), ['workspace:conversation']),
};

const WorkspaceBlocks: GraphSourceDescriptor = {
  id: 'workspace:blocks',
  label: 'Workspace blocks',
  description: 'Every semantic block in the workspace document.',
  resolve: (ctx) => dataset(workspaceNodes(ctx), workspaceEdges(ctx), ['workspace:blocks']),
};

const KnowledgeClaims: GraphSourceDescriptor = {
  id: 'knowledge:claims',
  label: 'Knowledge claims',
  description: 'Claims from the Knowledge inspector, sized by confidence.',
  capability: 'reasoning',
  resolve: (ctx) =>
    dataset(
      ctx.get.claims().map((claim: any): GraphDatasetNode => {
        const confidence = claim.truth?.c;
        const frequency = claim.truth?.f;
        return {
          id: claim.term,
          label: claim.term,
          term: claim.term,
          nodeType: 'claim',
          kind: 'claim',
          confidence,
          isContradiction: (claim.contradictions?.length ?? 0) > 0,
          metrics: {
            confidence,
            frequency,
            evidenceCount: claim.evidenceCount ?? 0,
            derivationCount: claim.derivations?.length ?? 0,
            contradiction: (claim.contradictions?.length ?? 0) > 0,
          },
          data: { claimTerm: claim.term, ...claim },
        };
      }),
      [],
      ['knowledge:claims']
    ),
};

const TraceEvents: GraphSourceDescriptor = {
  id: 'trace:events',
  label: 'Trace events',
  description: 'Recent cognitive events ordered by cycle.',
  resolve: (ctx) =>
    dataset(
      ctx.get.cognitiveEvents().map((event: any, index: number): GraphDatasetNode => ({
        id: String(event.id ?? `event:${index}`),
        label: String(event.type ?? event.kind ?? `event ${index + 1}`),
        kind: 'event',
        metrics: { confidence: undefined },
        data: event as Record<string, unknown>,
      })),
      [],
      ['trace:events']
    ),
};

export const BUILTIN_GRAPH_SOURCES: readonly GraphSourceDescriptor[] = [
  ReasoningAll,
  ReasoningBeliefs,
  ReasoningGoals,
  ReasoningContradictions,
  WorkspaceConversation,
  WorkspaceBlocks,
  KnowledgeClaims,
  TraceEvents,
];

const sources = new Map<string, GraphSourceDescriptor>(
  BUILTIN_GRAPH_SOURCES.map((source) => [source.id, source])
);

export const registerGraphSource = (source: GraphSourceDescriptor): GraphSourceDescriptor => {
  sources.set(source.id, source);
  return source;
};

export const getGraphSource = (id: string): GraphSourceDescriptor | undefined => sources.get(id);
export const listGraphSources = (): readonly GraphSourceDescriptor[] => [...sources.values()];

/** Resolve `auto` to the source that matches the legacy layer vocabulary. */
export const resolveSourceId = (source: string, layer: string): string => {
  if (source && source !== 'auto') return source;
  return layer === 'conversation' ? 'workspace:conversation' : 'reasoning:all';
};


export { engineNodes, engineEdges, workspaceNodes, workspaceEdges };
