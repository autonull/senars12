/**
 * Tour registry and definitions for video recording.
 *
 * Defines all available tours with their CLI commands, UI URLs, steps, and assertions.
 */

import type { Page } from 'playwright-core';

export interface TourStep {
  id: string;
  label: string;
  durationSec: number;
  action: 'mark' | 'click' | 'type' | 'wait' | 'navigate';
  selector?: string;
  text?: string;
  url?: string;
}

export interface TourAssertion {
  id: string;
  check: (page: Page, consoleErrors: string[], jsErrors: string[]) => Promise<boolean>;
  severity: 'error' | 'warning';
  description: string;
}

export interface TourDefinition {
  id: string;
  name: string;
  description: string;
  cliCommand: string;
  uiUrl: string;
  steps: TourStep[];
  assertions: TourAssertion[];
  defaultDurationSec: number;
  resolution: { width: number; height: number };
  fps: number;
}

export const TOUR_REGISTRY: Record<string, TourDefinition> = {
  imagine: {
    id: 'imagine',
    name: 'Cognitive Treadmill',
    description: 'Cognitive stress test scenarios via imagination engine',
    cliCommand: 'pnpm senars demo imagine --profile overload --multiplier 2 --analyze --steps 100',
    uiUrl: '',
    defaultDurationSec: 60,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    steps: [
      { id: 'start', label: 'Start cognitive treadmill', durationSec: 3, action: 'mark' },
      { id: 'generate', label: 'Generate overload scenario', durationSec: 10, action: 'wait' },
      { id: 'run-base', label: 'Run base scenario', durationSec: 15, action: 'wait' },
      { id: 'run-2x', label: 'Run 2x overload', durationSec: 15, action: 'wait' },
      { id: 'run-4x', label: 'Run 4x overload', durationSec: 15, action: 'wait' },
      { id: 'analyze', label: 'Architecture gap analysis', durationSec: 10, action: 'wait' },
      { id: 'complete', label: 'Treadmill complete', durationSec: 3, action: 'mark' },
    ],
    assertions: [
      {
        id: 'no-js-errors',
        description: 'No JavaScript errors',
        severity: 'error',
        check: async (_page: Page, _consoleErrors: string[], jsErrors: string[]) => {
          return jsErrors.length === 0;
        },
      },
      {
        id: 'cli-completes',
        description: 'CLI command completes successfully',
        severity: 'error',
        check: async (_page: Page, consoleErrors: string[], jsErrors: string[]) => {
          return consoleErrors.length === 0 && jsErrors.length === 0;
        },
      },
    ],
  },

  induction: {
    id: 'induction',
    name: 'Induction Reasoning',
    description: 'Test inductive reasoning chains',
    cliCommand: 'pnpm senars demo imagine --profile induction --seed 42 --steps 100',
    uiUrl: '',
    defaultDurationSec: 60,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    steps: [
      { id: 'start', label: 'Start induction test', durationSec: 3, action: 'mark' },
      { id: 'generate', label: 'Generate induction scenario', durationSec: 10, action: 'wait' },
      { id: 'execute', label: 'Execute reasoning chain', durationSec: 30, action: 'wait' },
      { id: 'verify', label: 'Verify induction result', durationSec: 10, action: 'wait' },
      { id: 'complete', label: 'Induction test complete', durationSec: 3, action: 'mark' },
    ],
    assertions: [
      {
        id: 'no-js-errors',
        description: 'No JavaScript errors',
        severity: 'error',
        check: async (_page: Page, _consoleErrors: string[], jsErrors: string[]) => {
          return jsErrors.length === 0;
        },
      },
      {
        id: 'cli-completes',
        description: 'CLI command completes successfully',
        severity: 'error',
        check: async (_page: Page, consoleErrors: string[], jsErrors: string[]) => {
          return consoleErrors.length === 0 && jsErrors.length === 0;
        },
      },
    ],
  },

  contradiction: {
    id: 'contradiction',
    name: 'Contradiction Storm',
    description: 'Stress test with contradictory beliefs',
    cliCommand: 'pnpm senars demo imagine --profile contradiction_storm --seed 42 --steps 100',
    uiUrl: '',
    defaultDurationSec: 60,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    steps: [
      { id: 'start', label: 'Start contradiction storm', durationSec: 3, action: 'mark' },
      { id: 'generate', label: 'Generate contradiction scenario', durationSec: 10, action: 'wait' },
      { id: 'inject', label: 'Inject contradictory beliefs', durationSec: 20, action: 'wait' },
      { id: 'detect', label: 'Detect contradiction', durationSec: 15, action: 'wait' },
      { id: 'resolve', label: 'Resolve via revision', durationSec: 10, action: 'wait' },
      { id: 'complete', label: 'Contradiction test complete', durationSec: 3, action: 'mark' },
    ],
    assertions: [
      {
        id: 'no-js-errors',
        description: 'No JavaScript errors',
        severity: 'error',
        check: async (_page: Page, _consoleErrors: string[], jsErrors: string[]) => {
          return jsErrors.length === 0;
        },
      },
      {
        id: 'cli-completes',
        description: 'CLI command completes successfully',
        severity: 'error',
        check: async (_page: Page, consoleErrors: string[], jsErrors: string[]) => {
          return consoleErrors.length === 0 && jsErrors.length === 0;
        },
      },
    ],
  },

  drift: {
    id: 'drift',
    name: 'Concept Drift',
    description: 'Test concept drift over time',
    cliCommand: 'pnpm senars demo imagine --profile drift --seed 42 --steps 100',
    uiUrl: '',
    defaultDurationSec: 60,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    steps: [
      { id: 'start', label: 'Start drift test', durationSec: 3, action: 'mark' },
      { id: 'generate', label: 'Generate drift scenario', durationSec: 10, action: 'wait' },
      { id: 'drift', label: 'Observe concept drift', durationSec: 30, action: 'wait' },
      { id: 'verify', label: 'Verify adaptation', durationSec: 10, action: 'wait' },
      { id: 'complete', label: 'Drift test complete', durationSec: 3, action: 'mark' },
    ],
    assertions: [
      {
        id: 'no-js-errors',
        description: 'No JavaScript errors',
        severity: 'error',
        check: async (_page: Page, _consoleErrors: string[], jsErrors: string[]) => {
          return jsErrors.length === 0;
        },
      },
      {
        id: 'cli-completes',
        description: 'CLI command completes successfully',
        severity: 'error',
        check: async (_page: Page, consoleErrors: string[], jsErrors: string[]) => {
          return consoleErrors.length === 0 && jsErrors.length === 0;
        },
      },
    ],
  },

  observe: {
    id: 'observe',
    name: 'Observe Program Run',
    description: 'Observe derivation correctness with console recording',
    cliCommand: 'pnpm senars observe run --program contradictory_sensors --surfaces console --lane hermetic',
    uiUrl: '/',
    defaultDurationSec: 60,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    steps: [
      { id: 'start', label: 'Start observe run', durationSec: 3, action: 'mark' },
      { id: 'program-load', label: 'Program loads', durationSec: 10, action: 'wait' },
      { id: 'derivation', label: 'Derivation runs', durationSec: 30, action: 'wait' },
      { id: 'verdict', label: 'Verdict displayed', durationSec: 10, action: 'wait' },
      { id: 'complete', label: 'Observe run complete', durationSec: 3, action: 'mark' },
    ],
    assertions: [
      {
        id: 'no-console-errors',
        description: 'No console errors',
        severity: 'warning',
        check: async (_page: Page, consoleErrors: string[]) => {
          return consoleErrors.length === 0;
        },
      },
      {
        id: 'cli-completes',
        description: 'CLI command completes successfully',
        severity: 'error',
        check: async (_page: Page, consoleErrors: string[], jsErrors: string[]) => {
          return consoleErrors.length === 0 && jsErrors.length === 0;
        },
      },
    ],
  },
};

export type TourId = keyof typeof TOUR_REGISTRY;

export function getTour(tourId: TourId): TourDefinition {
  const tour = TOUR_REGISTRY[tourId];
  if (!tour) {
    throw new Error(`Unknown tour: ${tourId}`);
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