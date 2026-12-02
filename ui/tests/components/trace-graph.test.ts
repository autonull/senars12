import { describe, expect, it } from 'vitest';
import {
  buildTraceGraph,
  dimTraceGraph,
  type TracePayload,
  traceNodeId,
} from '../../src/client/core/trace-graph';

const payload: TracePayload = {
  goalTerm: '(robin-->animal)',
  finalTruth: { frequency: 0.81, confidence: 0.9 },
  steps: [
    {
      ruleId: 'deduction',
      premises: ['(robin-->bird)', '(bird-->animal)'],
      conclusion: '(robin-->animal)',
      truth: { frequency: 0.81, confidence: 0.9 },
      truthFn: 'deduction',
      evidenceLineage: ['e1'],
      independence: 'independent',
    },
  ],
};

describe('buildTraceGraph', () => {
  it('lays out goal, rule and answer in camera-flight order', () => {
    const graph = buildTraceGraph(payload, 3);

    expect(graph.generation).toBe(3);
    expect(graph.path).toEqual([
      traceNodeId.goal(3),
      traceNodeId.rule(3, 0),
      traceNodeId.term(3, '(robin-->animal)'),
      traceNodeId.answer(3),
    ]);
    expect(graph.nodes.map((node) => node.id)).toContain(traceNodeId.answer(3));
    expect(graph.nodes.every((node) => node.id.startsWith('trace:3:'))).toBe(true);
  });

  it('labels each inference step with the rule and its truth math', () => {
    const graph = buildTraceGraph(payload, 0);
    const inference = graph.edges.find((edge) => edge.data.direction === 'rule-to-conclusion');

    expect(inference?.type).toBe('LabeledEdge');
    expect(inference?.data.label).toBe('deduction (deduction) · f=0.81 c=0.90');
  });

  it('keeps repeated premises as one node and reuses it across steps', () => {
    const repeated: TracePayload = {
      ...payload,
      steps: [
        payload.steps[0]!,
        {
          ...payload.steps[0]!,
          conclusion: '(robin-->mortal)',
          truth: { frequency: 0.7, confidence: 0.8 },
        },
      ],
    };
    const graph = buildTraceGraph(repeated, 0);
    const premises = graph.nodes.filter((node) => node.data.isTracePremise);

    expect(premises).toHaveLength(2);
    expect(graph.edges.filter((edge) => edge.data.direction === 'premise-to-rule')).toHaveLength(4);
  });
});

describe('dimTraceGraph', () => {
  it('pushes an older trace back and fades it for comparison', () => {
    const graph = buildTraceGraph(payload, 1);
    const dimmed = dimTraceGraph(graph, 1);
    const before = graph.nodes[0]!.position;
    const after = dimmed.nodes[0]!.position;

    expect(after[2]).toBe(before[2] - 600);
    expect(dimmed.nodes[0]!.data.opacity).toBeLessThan(1);
    expect(graph.nodes[0]!.data.opacity).toBeUndefined();
  });
});
