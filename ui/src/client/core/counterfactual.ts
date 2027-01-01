import type { GraphViewNode, GraphViewSpec } from './graph-view-spec';

export interface GraphCounterfactualCounts {
  readonly nodes: number;
  readonly edges: number;
  readonly contradictions: number;
  readonly derivations: number;
}

export interface GraphCounterfactualChange {
  readonly id: string;
  readonly label: string;
  readonly kind: 'removed' | 'added' | 'confidence' | 'frequency' | 'contradiction';
  readonly before?: number | boolean;
  readonly after?: number | boolean;
}

export interface GraphCounterfactualDiff {
  readonly baseline: GraphCounterfactualCounts;
  readonly variant: GraphCounterfactualCounts;
  readonly changes: readonly GraphCounterfactualChange[];
}

const visibleNodes = (spec: GraphViewSpec): readonly GraphViewNode[] =>
  spec.nodes.filter((node) => node.visible !== false);

const truthOf = (node: GraphViewNode): { frequency?: number; confidence?: number } => {
  const data = node.data as Record<string, unknown> | undefined;
  const truth = data?.truth as Record<string, unknown> | undefined;
  return {
    frequency: typeof truth?.frequency === 'number' ? truth.frequency : undefined,
    confidence: node.confidence ?? (typeof truth?.confidence === 'number' ? truth.confidence : undefined),
  };
};

const counts = (spec: GraphViewSpec): GraphCounterfactualCounts => {
  const nodes = visibleNodes(spec);
  const visibleIds = new Set(nodes.map((node) => node.id));
  const edges = spec.edges.filter(
    (edge) => edge.visible !== false && visibleIds.has(edge.source) && visibleIds.has(edge.target)
  );
  return {
    nodes: nodes.length,
    edges: edges.length,
    contradictions: nodes.filter((node) => node.isContradiction === true).length,
    derivations: spec.edges.filter(
      (edge) =>
        edge.visible !== false &&
        (edge.type === 'derivation' ||
          edge.type === 'derived-from' ||
          (edge.data as Record<string, unknown> | undefined)?.kind === 'derived-from')
    ).length,
  };
};

/** Pure comparison between the live graph spec and a read-only counterfactual variant. */
export function diffGraphSpecs(
  baseline: GraphViewSpec,
  variant: GraphViewSpec
): GraphCounterfactualDiff {
  const before = new Map(visibleNodes(baseline).map((node) => [node.id, node]));
  const after = new Map(visibleNodes(variant).map((node) => [node.id, node]));
  const changes: GraphCounterfactualChange[] = [];
  for (const [id, node] of before) {
    const other = after.get(id);
    if (!other) {
      changes.push({ id, label: node.label, kind: 'removed' });
      continue;
    }
    const a = truthOf(node);
    const b = truthOf(other);
    if (a.frequency !== b.frequency) {
      changes.push({
        id,
        label: node.label,
        kind: 'frequency',
        before: a.frequency,
        after: b.frequency,
      });
    }
    if (a.confidence !== b.confidence) {
      changes.push({
        id,
        label: node.label,
        kind: 'confidence',
        before: a.confidence,
        after: b.confidence,
      });
    }
    if (Boolean(node.isContradiction) !== Boolean(other.isContradiction)) {
      changes.push({
        id,
        label: node.label,
        kind: 'contradiction',
        before: Boolean(node.isContradiction),
        after: Boolean(other.isContradiction),
      });
    }
  }
  for (const [id, node] of after) {
    if (!before.has(id)) changes.push({ id, label: node.label, kind: 'added' });
  }
  return { baseline: counts(baseline), variant: counts(variant), changes };
}
