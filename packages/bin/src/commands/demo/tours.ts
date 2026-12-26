/**
 * Tour registry and definitions for video recording.
 *
 * Defines all available tours with their CLI commands, UI URLs, steps, and assertions.
 */

import type { Page } from 'playwright-core';
import type { TourAssertion, TourDefinition, TourId, TourStep } from './lib/types';

const createAssertion = {
  noJsErrors: (): TourAssertion => ({
    id: 'no-js-errors',
    description: 'No JavaScript errors',
    severity: 'error' as const,
    check: async (_page: Page, _consoleErrors: string[], jsErrors: string[]) =>
      jsErrors.length === 0,
  }),
  noConsoleErrors: (): TourAssertion => ({
    id: 'no-console-errors',
    description: 'No console errors',
    severity: 'warning' as const,
    check: async (_page: Page, consoleErrors: string[]) => consoleErrors.length === 0,
  }),
  cliCompletes: (): TourAssertion => ({
    id: 'cli-completes',
    description: 'CLI command completes successfully',
    severity: 'error' as const,
    check: async (_page: Page, consoleErrors: string[], jsErrors: string[]) =>
      consoleErrors.length === 0 && jsErrors.length === 0,
  }),
  traceRenders: (): TourAssertion => ({
    id: 'trace-renders',
    description: 'Trace DAG renders a goal and an answer',
    severity: 'error' as const,
    check: async (page: Page) =>
      Boolean(
        await page.evaluate(`(() => {
          const ids = window.__testApi?.spacegraph?.getTraceNodeIds?.() ?? [];
          return ids.includes('trace:0:goal') && ids.includes('trace:0:answer');
        })()`)
      ),
  }),
  twoTraceOverlays: (): TourAssertion => ({
    id: 'two-trace-overlays',
    description: 'The previous trace stays dimmed beside the active one',
    severity: 'error' as const,
    check: async (page: Page) =>
      Boolean(await page.evaluate(`window.__testApi?.spacegraph?.getTraceOverlayCount?.() === 2`)),
  }),
  knowledgeSurfaces: (): TourAssertion => ({
    id: 'knowledge-surfaces',
    description: 'Knowledge review, MeTTa browse and notebook export are available',
    severity: 'error' as const,
    check: async (page: Page) =>
      Boolean(
        await page.evaluate(`(() => {
          const panel = document.querySelector('s-knowledge-panel');
          if (!panel?.shadowRoot) return false;
          return ['tab-review', 'tab-metta', 'tab-notebook', 'export-markdown', 'create-share']
            .every((id) => !!panel.shadowRoot.querySelector('[data-action="' + id + '"]'));
        })()`)
      ),
  }),
};

const TRACE_PAYLOAD = {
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

const COMPARE_TRACE_PAYLOAD = { ...TRACE_PAYLOAD, goalTerm: '(robin-->mortal)' };

const traceExpression = (payload: unknown): string =>
  `window.__testApi.spacegraph.trace(${JSON.stringify(payload)})`;

function createAssertions(...keys: Array<keyof typeof createAssertion>): TourAssertion[] {
  return keys.map((k) => createAssertion[k]());
}

function createCommonSteps(
  baseSteps: Omit<TourStep, 'id' | 'label' | 'durationSec' | 'action'>[]
): TourStep[] {
  return baseSteps.map((step, i) => ({
    id: `step-${i + 1}`,
    label: `Step ${i + 1}`,
    durationSec: 10,
    action: 'wait' as const,
    ...step,
  }));
}

const COMMON_CONFIG = {
  resolution: { width: 1280, height: 720 },
  fps: 30,
  defaultDurationSec: 60,
};

export const TOUR_REGISTRY: Record<string, TourDefinition> = {
  coprocessor: {
    id: 'coprocessor',
    name: 'Coprocessor Profile',
    description: 'Logic engine with embedding oracle for semantic search demo',
    cliCommand: 'pnpm senars run --profile coprocessor',
    uiUrl: '/apps/studio/?preset=chat-graph&mode=3d',
    defaultDurationSec: 60,
    resolution: COMMON_CONFIG.resolution,
    fps: COMMON_CONFIG.fps,
    steps: [
      { id: 'start', label: 'Start coprocessor demo', durationSec: 3, action: 'mark' },
      { id: 'profile', label: 'Show coprocessor profile', durationSec: 5, action: 'evaluate', expression: "console.log('Coprocessor: Logic + Embeddings')" },
      { id: 'embedding', label: 'Demonstrate embedding search', durationSec: 15, action: 'wait' },
      { id: 'retrieval', label: 'Show retrieval results', durationSec: 10, action: 'wait' },
      { id: 'reasoning', label: 'Run logical reasoning with embeddings', durationSec: 15, action: 'wait' },
      { id: 'complete', label: 'Coprocessor demo complete', durationSec: 3, action: 'mark' },
    ],
    assertions: createAssertions('noJsErrors', 'cliCompletes', 'noConsoleErrors'),
  },

  imagine: {
    id: 'imagine',
    name: 'Cognitive Treadmill',
    description: 'Cognitive stress test scenarios via imagination engine',
    cliCommand: 'pnpm senars demo imagine --profile overload --multiplier 2 --analyze --steps 100',
    uiUrl: '',
    defaultDurationSec: 60,
    resolution: COMMON_CONFIG.resolution,
    fps: COMMON_CONFIG.fps,
    steps: [
      { id: 'start', label: 'Start cognitive treadmill', durationSec: 3, action: 'mark' },
      { id: 'generate', label: 'Generate overload scenario', durationSec: 10, action: 'wait' },
      { id: 'run-base', label: 'Run base scenario', durationSec: 15, action: 'wait' },
      { id: 'run-2x', label: 'Run 2x overload', durationSec: 15, action: 'wait' },
      { id: 'run-4x', label: 'Run 4x overload', durationSec: 15, action: 'wait' },
      { id: 'analyze', label: 'Architecture gap analysis', durationSec: 10, action: 'wait' },
      { id: 'complete', label: 'Treadmill complete', durationSec: 3, action: 'mark' },
    ],
    assertions: createAssertions('noJsErrors', 'cliCompletes', 'noConsoleErrors'),
  },

  induction: {
    id: 'induction',
    name: 'Induction Reasoning',
    description: 'Test inductive reasoning chains',
    cliCommand: 'pnpm senars demo imagine --profile induction --seed 42 --steps 100',
    uiUrl: '',
    defaultDurationSec: 60,
    resolution: COMMON_CONFIG.resolution,
    fps: COMMON_CONFIG.fps,
    steps: [
      { id: 'start', label: 'Start induction test', durationSec: 3, action: 'mark' },
      { id: 'generate', label: 'Generate induction scenario', durationSec: 10, action: 'wait' },
      { id: 'execute', label: 'Execute reasoning chain', durationSec: 30, action: 'wait' },
      { id: 'verify', label: 'Verify induction result', durationSec: 10, action: 'wait' },
      { id: 'complete', label: 'Induction test complete', durationSec: 3, action: 'mark' },
    ],
    assertions: createAssertions('noJsErrors', 'cliCompletes'),
  },

  contradiction: {
    id: 'contradiction',
    name: 'Contradiction Storm',
    description: 'Stress test with contradictory beliefs',
    cliCommand: 'pnpm senars demo imagine --profile contradiction_storm --seed 42 --steps 100',
    uiUrl: '',
    defaultDurationSec: 60,
    resolution: COMMON_CONFIG.resolution,
    fps: COMMON_CONFIG.fps,
    steps: [
      { id: 'start', label: 'Start contradiction storm', durationSec: 3, action: 'mark' },
      { id: 'generate', label: 'Generate contradiction scenario', durationSec: 10, action: 'wait' },
      { id: 'inject', label: 'Inject contradictory beliefs', durationSec: 20, action: 'wait' },
      { id: 'detect', label: 'Detect contradiction', durationSec: 15, action: 'wait' },
      { id: 'resolve', label: 'Resolve via revision', durationSec: 10, action: 'wait' },
      { id: 'complete', label: 'Contradiction test complete', durationSec: 3, action: 'mark' },
    ],
    assertions: createAssertions('noJsErrors', 'cliCompletes'),
  },

  drift: {
    id: 'drift',
    name: 'Concept Drift',
    description: 'Test concept drift over time',
    cliCommand: 'pnpm senars demo imagine --profile drift --seed 42 --steps 100',
    uiUrl: '',
    defaultDurationSec: 60,
    resolution: COMMON_CONFIG.resolution,
    fps: COMMON_CONFIG.fps,
    steps: [
      { id: 'start', label: 'Start drift test', durationSec: 3, action: 'mark' },
      { id: 'generate', label: 'Generate drift scenario', durationSec: 10, action: 'wait' },
      { id: 'drift', label: 'Observe concept drift', durationSec: 30, action: 'wait' },
      { id: 'verify', label: 'Verify adaptation', durationSec: 10, action: 'wait' },
      { id: 'complete', label: 'Drift test complete', durationSec: 3, action: 'mark' },
    ],
    assertions: createAssertions('noJsErrors', 'cliCompletes'),
  },

  observe: {
    id: 'observe',
    name: 'Observe Program Run',
    description: 'Observe derivation correctness with console recording',
    cliCommand:
      'pnpm senars observe run --program contradictory_sensors --surfaces console --lane hermetic',
    uiUrl: '/apps/studio/?preset=chat-graph&mode=3d',
    defaultDurationSec: 60,
    resolution: COMMON_CONFIG.resolution,
    fps: COMMON_CONFIG.fps,
    steps: [
      { id: 'start', label: 'Start observe run', durationSec: 3, action: 'mark' },
      { id: 'ready', label: 'Studio graph ready', durationSec: 2, action: 'wait' },
      {
        id: 'trace-one',
        label: 'Show deduction trace',
        durationSec: 1,
        action: 'evaluate',
        expression: traceExpression(TRACE_PAYLOAD),
      },
      { id: 'hold-one', label: 'Hold labelled proof DAG', durationSec: 8, action: 'wait' },
      {
        id: 'trace-two',
        label: 'Compare a second trace',
        durationSec: 1,
        action: 'evaluate',
        expression: traceExpression(COMPARE_TRACE_PAYLOAD),
      },
      {
        id: 'hold-two',
        label: 'First trace dimmed behind the second',
        durationSec: 8,
        action: 'wait',
      },
      { id: 'complete', label: 'Observe run complete', durationSec: 2, action: 'mark' },
    ],
    assertions: createAssertions(
      'noConsoleErrors',
      'cliCompletes',
      'traceRenders',
      'twoTraceOverlays'
    ),
  },

  'adaptive-flows': {
    id: 'adaptive-flows',
    name: 'Adaptive Knowledge & Curation',
    description: 'Review claims with audit/undo, browse MeTTa space, export a notebook brief and share a link',
    cliCommand: 'pnpm demo',
    uiUrl: '/apps/explore/?preset=chat-graph',
    defaultDurationSec: 40,
    resolution: COMMON_CONFIG.resolution,
    fps: COMMON_CONFIG.fps,
    steps: [
      { id: 'start', label: 'Open Knowledge workspace', durationSec: 3, action: 'mark' },
      { id: 'open-panel', label: 'Open the Knowledge panel', durationSec: 3, action: 'click', selector: '[data-action="knowledge"]' },
      { id: 'review', label: 'Inspect claims and curation audit', durationSec: 8, action: 'wait' },
      { id: 'metta', label: 'Browse MeTTa space', durationSec: 5, action: 'click', selector: 's-knowledge-panel [data-action="tab-metta"]' },
      { id: 'metta-query', label: 'Evaluate a MeTTa expression', durationSec: 6, action: 'wait' },
      { id: 'notebook', label: 'Open notebook export', durationSec: 5, action: 'click', selector: 's-knowledge-panel [data-action="tab-notebook"]' },
      { id: 'export', label: 'Export a notebook brief and share link', durationSec: 6, action: 'wait' },
      { id: 'complete', label: 'Adaptive knowledge flow complete', durationSec: 2, action: 'mark' },
    ],
    assertions: createAssertions('noJsErrors', 'cliCompletes', 'knowledgeSurfaces'),
  },
};

export function getTour(tourId: TourId): TourDefinition {
  const tour = TOUR_REGISTRY[tourId];
  if (!tour) {
    throw new Error(`Unknown tour: ${tourId} (valid: ${getAllTourIds().join('|')})`);
  }
  return tour;
}

export function getAllTourIds(): TourId[] {
  return Object.keys(TOUR_REGISTRY) as TourId[];
}

export function validateTour(tour: TourDefinition): string[] {
  const errors: string[] = [];

  if (!tour.id || !tour.name) {
    errors.push('Tour must have id and name');
  }

  if (tour.steps.length === 0) {
    errors.push('Tour must have at least one step');
  }

  for (const step of tour.steps) {
    if (!step.id || !step.label) {
      errors.push(`Step missing id or label: ${JSON.stringify(step)}`);
    }
    if (step.durationSec <= 0) {
      errors.push(`Step duration must be positive: ${step.id}`);
    }
  }

  for (const assertion of tour.assertions) {
    if (!assertion.id || !assertion.check) {
      errors.push(`Assertion missing id or check function: ${JSON.stringify(assertion)}`);
    }
  }

  return errors;
}
