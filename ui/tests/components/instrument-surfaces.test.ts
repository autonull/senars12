import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/instrument/drive-inspector';
import '../../src/client/components/instrument/counterfactual-panel';
import '../../src/client/components/instrument/evidence-braid';
import '../../src/client/components/instrument/derivation-hierarchy';
import {
  $calibration,
  $drives,
  calibrationFromEvents,
  drivesFromEvents,
} from '../../src/client/core/drives';
import { diffGraphSpecs } from '../../src/client/core/counterfactual';
import { buildEvidenceBraid } from '../../src/client/core/evidence-braid';import {
  buildDerivationHierarchy,
  visibleHierarchyIds,
} from '../../src/client/core/derivation-hierarchy';
import {
  $cognitiveEvents,
  $graphEdges,
  $graphNodes,
  $workspaceGraph,
  emptyWorkspaceGraph,
} from '../../src/client/core/store';
import { buildGraphViewSpec } from '../../src/client/spacegraph/graph-view-model';
const mount = async (tag: string) => {
  const el = document.createElement(tag) as HTMLElement & { updateComplete: Promise<boolean> };
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
};

const derivationEvent = () =>
  ({
    type: 'derivation.record',
    engine: 'nar',
    timestamp: 10,
    correlationId: 'corr',
    payload: {
      derivationId: 'd1',
      taskId: 't1',
      goalTerm: '(a-->c)',
      steps: [
        {
          stepId: 's1',
          ruleId: 'deduction',
          ruleCategory: 'structural',
          premises: ['(a-->b)'],
          conclusion: '(a-->c)',
          truth: { frequency: 0.9, confidence: 0.7 },
          evidenceLineage: ['e1'],
          independence: 'independent',
        },
        {
          stepId: 's2',
          ruleId: 'deduction',
          ruleCategory: 'structural',
          premises: ['(x-->a)', '(a-->b)'],
          conclusion: '(a-->b)',
          truth: { frequency: 0.8, confidence: 0.6 },
          evidenceLineage: ['e1', 'e2'],
          independence: 'dependent',
        },
      ],
      finalTruth: { frequency: 0.9, confidence: 0.7 },
      totalCycles: 2,
      maxDepthReached: 2,
      timestamp: 10,
      engine: 'nar',
      raw: {},
    },
  }) as never;

describe('drives and calibration', () => {
  beforeEach(() => $cognitiveEvents.set([]));
  afterEach(() => {
    $cognitiveEvents.set([]);
    $drives.set([]);
    $calibration.set(null);
  });

  it('projects the latest drive urgency and calibration stamp from events', () => {
    const events = [
      { type: 'drive.changed', timestamp: 1, payload: { drive: 'curiosity', urgency: 0.4 } },
      { type: 'drive.changed', timestamp: 2, payload: { drive: 'curiosity', urgency: 0.8 } },
      {
        type: 'judgment.resolved',
        timestamp: 3,
        payload: { calibrationVersion: 'v2', calibrationDigest: 'abc123' },
      },
    ] as never;
    expect(drivesFromEvents(events)).toEqual([{ id: 'curiosity', urgency: 0.8, updatedAt: 2 }]);
    expect(calibrationFromEvents(events)).toMatchObject({
      version: 'v2',
      digest: 'abc123',
      updatedAt: 3,
    });
    $cognitiveEvents.set(events);
    expect($drives.get()).toHaveLength(1);
    expect($calibration.get()?.version).toBe('v2');
  });

  it('renders driven urgency and honest uncalibrated state', async () => {
    $cognitiveEvents.set([
      { type: 'drive.changed', timestamp: 1, payload: { drive: 'curiosity', urgency: 0.75 } },
    ] as never);
    const el = await mount('s-drive-inspector');
    expect(el.shadowRoot?.querySelector('[data-drive="curiosity"]')?.textContent).toContain('0.75');
    expect(el.shadowRoot?.querySelector('[data-action="calibration-state"]')?.textContent).toContain(
      'Uncalibrated'
    );
    $cognitiveEvents.set([
      { type: 'drive.changed', timestamp: 1, payload: { drive: 'curiosity', urgency: 0.75 } },
      {
        type: 'judgment.resolved',
        timestamp: 4,
        payload: { calibrationVersion: 'v2', calibrationDigest: 'digest' },
      },
    ] as never);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="calibration-state"]')?.textContent).toContain(
      'Calibrated · v2'
    );
    el.remove();
  });
});

describe('counterfactual ablation', () => {
  beforeEach(() => {
    $graphNodes.set(new Map([
      ['n1', { id: 'n1', label: 'n1', term: 'n1', nodeType: 'nar:concept', priority: 0.5, confidence: 0.8, truth: { frequency: 0.9, confidence: 0.8 } }],
      ['n2', { id: 'n2', label: 'n2', term: 'n2', nodeType: 'nar:concept', priority: 0.5, confidence: 0.4, truth: { frequency: 0.5, confidence: 0.4 } }],
    ] as never));
    $graphEdges.set(new Map([
      ['n1->n2', { source: 'n1', target: 'n2', type: 'derivation', confidence: 0.8 }],
    ] as never));
    $workspaceGraph.set(emptyWorkspaceGraph());
  });
  afterEach(() => {
    $graphNodes.set(new Map());
    $graphEdges.set(new Map());
    $workspaceGraph.set(emptyWorkspaceGraph());
  });

  it('differs live vs source-ablated specs without mutating the baseline', () => {
    const baseline = buildGraphViewSpec('2d', 'cf');
    const variant = buildGraphViewSpec('2d', 'cf', undefined, { ablateSource: 'reasoning:all' });
    const diff = diffGraphSpecs(baseline, variant);
    expect(diff.baseline.nodes).toBe(2);
    expect(diff.variant.nodes).toBe(0);
    expect(diff.changes.filter((change) => change.kind === 'removed')).toHaveLength(2);
    expect(buildGraphViewSpec('2d', 'cf').nodes).toHaveLength(2);
  });

  it('renders the ablation control and source diff', async () => {
    const el = await mount('s-counterfactual-panel');
    const select = el.shadowRoot?.querySelector<HTMLSelectElement>('select')!;
    select.value = 'reasoning:all';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[data-action="counterfactual-summary"]')?.textContent).toContain(
      '2 → 0'
    );
    expect(el.shadowRoot?.querySelectorAll('[data-change="removed"]')).toHaveLength(2);
    el.remove();
  });
});

describe('evidence braid', () => {
  it('collapses shared lineage into one strand and flags laundering', () => {
    const record = (derivationEvent() as { payload: never }).payload as never;
    const braid = buildEvidenceBraid(record.steps ?? []);
    expect(braid.uniqueEvidence).toBe(2);
    expect(braid.repeatedEvidence).toBe(1);
    expect(braid.laundering).toBe(true);
    expect(braid.strands.find((strand) => strand.id === 'e1')?.shared).toBe(true);
    expect(braid.strands.find((strand) => strand.id === 'e1')?.stepIndices).toEqual([0, 1]);
    expect(braid.dependentSteps).toBe(1);
  });

  it('renders shared strands once in the braid view', async () => {
    $cognitiveEvents.set([derivationEvent()]);
    const el = await mount('s-evidence-braid');
    expect(el.shadowRoot?.querySelectorAll('[data-strand-id="e1"]')).toHaveLength(1);
    expect(el.shadowRoot?.querySelector('[data-strand-id="e1"]')?.getAttribute('data-shared')).toBe(
      'true'
    );
    expect(el.shadowRoot?.querySelector('[data-action="braid-warning"]')?.textContent).toContain(
      'one strand'
    );
    el.remove();
    $cognitiveEvents.set([]);
  });
});

describe('derivation hierarchy', () => {
  it('nests premises under their derived conclusions and exposes visible order', () => {
    const record = (derivationEvent() as { payload: never }).payload as never;
    const root = buildDerivationHierarchy(record)!;
    expect(root.kind).toBe('goal');
    expect(root.label).toBe('(a-->c)');
    expect(root.children.map((child) => child.label)).toEqual(['(a-->b)']);
    expect(root.children[0]?.kind).toBe('conclusion');
    expect(root.children[0]?.children.map((child) => child.label)).toEqual(['(x-->a)', '(a-->b)']);
    expect(visibleHierarchyIds(root, new Set([root.id]))).toEqual([root.id, root.children[0]!.id]);
    expect(
      visibleHierarchyIds(root, new Set([root.id, root.children[0]!.id])).length
    ).toBeGreaterThan(2);
  });

  it('renders a keyboard tree with readable levels', async () => {
    $cognitiveEvents.set([derivationEvent()]);
    const el = await mount('s-derivation-hierarchy');
    const root = el.shadowRoot?.querySelector<HTMLElement>('[role="treeitem"]')!;
    expect(root.getAttribute('aria-level')).toBe('1');
    expect(root.getAttribute('aria-expanded')).toBe('true');
    expect(root.tabIndex).toBe(0);
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await new Promise((resolve) => queueMicrotask(resolve));
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('[role="treeitem"][aria-level="2"]')?.getAttribute('aria-selected')).toBe(
      'true'
    );
    el.remove();
    $cognitiveEvents.set([]);
  });
});
