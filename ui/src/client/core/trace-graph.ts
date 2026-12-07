/**
 * Derivation trace graph — pure projection of a derivation record into the
 * 3D proof DAG the viewport renders. Kept free of SpaceGraph so the layout,
 * ids and labels are testable without WebGL.
 */
import { getOrInsert } from '@senars/util/collections';
export interface TraceStep {
  ruleId: string;
  premises: readonly string[];
  conclusion: string;
  truth: { frequency: number; confidence: number };
  truthFn?: string;
  substitution?: Record<string, string>;
  evidenceLineage: readonly string[];
  independence: 'independent' | 'dependent';
}

export interface TracePayload {
  steps: ReadonlyArray<TraceStep>;
  goalTerm: string;
  finalTruth: { frequency: number; confidence: number };
}

export interface TraceNodeSpec {
  id: string;
  type: 'ShapeNode';
  label: string;
  position: [number, number, number];
  data: Record<string, unknown>;
}

export interface TraceEdgeSpec {
  id: string;
  source: string;
  target: string;
  type: 'CurvedEdge' | 'LabeledEdge';
  data: Record<string, unknown>;
}

export interface TraceGraph {
  generation: number;
  nodes: TraceNodeSpec[];
  edges: TraceEdgeSpec[];
  /** Node ids in camera-flight order: goal → (rule → conclusion)* → answer. */
  path: string[];
}

const STEP_SPACING = 300;
const PREMISE_SPACING = 150;
const PREMISE_Y = 200;
const RULE_Y = 0;
const CONCLUSION_Y = -200;

const color = {
  premise: 0x4488ff,
  rule: 0xffaa00,
  conclusion: 0x00cc88,
  answer: 0x00ff88,
  goal: 0xff4444,
} as const;

const truthLabel = (truth: { frequency: number; confidence: number }): string =>
  `f=${truth.frequency.toFixed(2)} c=${truth.confidence.toFixed(2)}`;

export const traceNodeId = {
  goal: (generation: number) => `trace:${generation}:goal`,
  term: (generation: number, term: string) => `trace:${generation}:term:${term}`,
  rule: (generation: number, step: number) => `trace:${generation}:rule:${step}`,
  answer: (generation: number) => `trace:${generation}:answer`,
};

export function buildTraceGraph(payload: TracePayload, generation = 0): TraceGraph {
  const nodes: TraceNodeSpec[] = [];
  const edges: TraceEdgeSpec[] = [];
  const path: string[] = [];
  const terms = new Map<string, TraceNodeSpec>();

  const addTerm = (
    term: string,
    position: [number, number, number],
    data: Record<string, unknown>
  ): TraceNodeSpec =>
    getOrInsert(terms, term, () => {
      const node: TraceNodeSpec = {
        id: traceNodeId.term(generation, term),
        type: 'ShapeNode',
        label: term,
        position,
        data: { term, ...data },
      };
      terms.set(term, node);
      nodes.push(node);
      return node;
    });

  const goalId = traceNodeId.goal(generation);
  nodes.push({
    id: goalId,
    type: 'ShapeNode',
    label: `? ${payload.goalTerm}`,
    position: [-STEP_SPACING, RULE_Y, 0],
    data: { term: payload.goalTerm, isTraceGoal: true, size: 35, color: color.goal },
  });
  path.push(goalId);

  payload.steps.forEach((step, stepIndex) => {
    const stepX = stepIndex * STEP_SPACING;
    const ruleId = traceNodeId.rule(generation, stepIndex);

    step.premises.forEach((premise, premiseIndex) => {
      const offset = (premiseIndex - (step.premises.length - 1) / 2) * PREMISE_SPACING;
      const premiseNode = addTerm(premise, [stepX + offset, PREMISE_Y, 0], {
        isTracePremise: true,
        stepIndex,
        size: 30,
        color: color.premise,
      });
      edges.push({
        id: `trace:${generation}:edge:${premiseNode.id}->${ruleId}`,
        source: premiseNode.id,
        target: ruleId,
        type: 'CurvedEdge',
        data: { isTraceEdge: true, stepIndex, direction: 'premise-to-rule', color: 0x8888ff },
      });
    });

    const ruleLabel = step.truthFn ? `${step.ruleId} (${step.truthFn})` : step.ruleId;
    nodes.push({
      id: ruleId,
      type: 'ShapeNode',
      label: ruleLabel,
      position: [stepX, RULE_Y, 0],
      data: {
        rule: step.ruleId,
        truthFn: step.truthFn,
        truth: step.truth,
        isTraceRule: true,
        stepIndex,
        size: 25,
        color: color.rule,
      },
    });

    const conclusionNode = addTerm(step.conclusion, [stepX, CONCLUSION_Y, 0], {
      isTraceConclusion: true,
      stepIndex,
      truth: step.truth,
      rule: step.ruleId,
      size: 40,
      color: color.conclusion,
    });

    edges.push({
      id: `trace:${generation}:edge:${ruleId}->${conclusionNode.id}`,
      source: ruleId,
      target: conclusionNode.id,
      type: 'LabeledEdge',
      data: {
        isTraceEdge: true,
        stepIndex,
        direction: 'rule-to-conclusion',
        color: color.answer,
        label: `${ruleLabel} · ${truthLabel(step.truth)}`,
        labelColor: '#aaffdd',
        fontSize: '11px',
      },
    });

    path.push(ruleId, conclusionNode.id);
  });

  const finalStep = payload.steps.at(-1);
  if (finalStep) {
    const answerId = traceNodeId.answer(generation);
    nodes.push({
      id: answerId,
      type: 'ShapeNode',
      label: `✓ ${finalStep.conclusion} [${truthLabel(payload.finalTruth)}]`,
      position: [payload.steps.length * STEP_SPACING, RULE_Y, 0],
      data: {
        term: finalStep.conclusion,
        isTraceAnswer: true,
        truth: payload.finalTruth,
        size: 45,
        color: color.answer,
      },
    });
    edges.push({
      id: `trace:${generation}:edge:${traceNodeId.rule(generation, payload.steps.length - 1)}->${answerId}`,
      source: traceNodeId.rule(generation, payload.steps.length - 1),
      target: answerId,
      type: 'LabeledEdge',
      data: {
        isTraceEdge: true,
        stepIndex: payload.steps.length - 1,
        direction: 'rule-to-answer',
        color: color.answer,
        label: `answer · ${truthLabel(payload.finalTruth)}`,
        labelColor: '#aaffdd',
        fontSize: '11px',
      },
    });
    path.push(answerId);
  }

  return { generation, nodes, edges, path };
}

/** Shift an overlay behind the active one and fade it, so two traces compare side by side. */
export function dimTraceGraph(graph: TraceGraph, depth = 1): TraceGraph {
  const z = -depth * 600;
  const opacity = Math.max(0.15, 1 - depth * 0.6);
  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      position: [node.position[0], node.position[1], node.position[2] + z],
      data: { ...node.data, opacity },
    })),
    edges: graph.edges.map((edge) => ({
      ...edge,
      data: { ...edge.data, opacity },
    })),
  };
}
