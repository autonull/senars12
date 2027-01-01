/**
 * Hierarchical derivation projection — turns a derivation record into a
 * readable goal → conclusion → premise tree. Steps reuse a premise that is
 * itself a prior conclusion, so a chain renders once at its true depth rather
 * than flattened into a list.
 */
import type { DerivationRecordData, DerivationStepData } from './block-payload';

export interface DerivationHierarchyNode {
  readonly id: string;
  readonly label: string;
  readonly kind: 'goal' | 'conclusion' | 'premise';
  readonly ruleId?: string;
  readonly independence?: 'independent' | 'dependent';
  readonly truth?: { readonly frequency: number; readonly confidence: number };
  readonly evidenceCount?: number;
  readonly children: readonly DerivationHierarchyNode[];
}

const stepFor = (
  steps: readonly DerivationStepData[],
  term: string
): DerivationStepData | undefined => {
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    if (steps[index]?.conclusion === term) return steps[index];
  }
  return undefined;
};

const buildTerm = (
  steps: readonly DerivationStepData[],
  term: string,
  seen: ReadonlySet<string>,
  root: boolean
): DerivationHierarchyNode => {
  const step = stepFor(steps, term);
  const cyclic = seen.has(term);
  const children =
    step && !cyclic
      ? step.premises.map((premise) =>
          buildTerm(steps, premise, new Set([...seen, term]), false)
        )
      : [];
  return {
    id: `${root ? 'goal' : 'derivation'}:${term}`,
    label: term,
    kind: step ? (root ? 'goal' : 'conclusion') : 'premise',
    ruleId: step?.ruleId,
    independence: step?.independence === 'dependent' ? 'dependent' : step ? 'independent' : undefined,
    truth: step?.truth,
    evidenceCount: step?.evidenceLineage.length,
    children,
  };
};

export function buildDerivationHierarchy(
  record: Pick<DerivationRecordData, 'goalTerm' | 'steps' | 'finalTruth'>
): DerivationHierarchyNode | null {
  if (record.steps.length === 0) return null;
  const goal = record.goalTerm || record.steps.at(-1)!.conclusion;
  const root = buildTerm(record.steps, goal, new Set(), true);
  if (!root.truth) {
    const finalStep = record.steps.at(-1)!;
    return {
      ...root,
      ruleId: finalStep.ruleId,
      independence: finalStep.independence === 'dependent' ? 'dependent' : 'independent',
      truth: record.finalTruth,
      evidenceCount: finalStep.evidenceLineage.length,
    };
  }
  return root;
}

/** Depth-first ids in visible order for keyboard traversal. */
export function visibleHierarchyIds(
  root: DerivationHierarchyNode,
  expanded: ReadonlySet<string>
): string[] {
  const ids: string[] = [];
  const walk = (node: DerivationHierarchyNode): void => {
    ids.push(node.id);
    if (expanded.has(node.id)) for (const child of node.children) walk(child);
  };
  walk(root);
  return ids;
}
