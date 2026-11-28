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
  arcade: {
    id: 'arcade',
    name: 'Arcade Tournament',
    description: 'Cognitive games tournament with multiple arms',
    cliCommand: 'pnpm senars demo arcade --games snake,tetris,2048 --arms heuristic,random,manifold --episodes 2 --render',
    uiUrl: '/',
    defaultDurationSec: 120,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    steps: [
      { id: 'start', label: 'Start tournament', durationSec: 3, action: 'mark' },
      { id: 'snake-heuristic', label: 'Snake with heuristic arm', durationSec: 15, action: 'wait' },
      { id: 'snake-random', label: 'Snake with random arm', durationSec: 15, action: 'wait' },
      { id: 'snake-manifold', label: 'Snake with manifold arm', durationSec: 15, action: 'wait' },
      { id: 'tetris-heuristic', label: 'Tetris with heuristic arm', durationSec: 15, action: 'wait' },
      { id: 'tetris-random', label: 'Tetris with random arm', durationSec: 15, action: 'wait' },
      { id: 'tetris-manifold', label: 'Tetris with manifold arm', durationSec: 15, action: 'wait' },
      { id: '2048-heuristic', label: '2048 with heuristic arm', durationSec: 15, action: 'wait' },
      { id: '2048-random', label: '2048 with random arm', durationSec: 15, action: 'wait' },
      { id: '2048-manifold', label: '2048 with manifold arm', durationSec: 15, action: 'wait' },
      { id: 'leaderboard', label: 'Show final leaderboard', durationSec: 5, action: 'wait' },
    ],
    assertions: [
      {
        id: 'leaderboard-all-arms',
        description: 'Leaderboard shows at least 3 arms',
        severity: 'error',
        check: async (page: Page) => {
          const rows = await page.locator('[data-leaderboard] tr').count();
          return rows >= 3;
        },
      },
      {
        id: 'decision-overlay-visible',
        description: 'Decision overlay is visible',
        severity: 'error',
        check: async (page: Page) => {
          return await page.locator('[data-decision-overlay]').isVisible();
        },
      },
      {
        id: 'no-console-errors',
        description: 'No console errors',
        severity: 'warning',
        check: async (_page: Page, consoleErrors: string[]) => {
          return consoleErrors.length === 0;
        },
      },
    ],
  },

  repl: {
    id: 'repl',
    name: 'REPL Playground',
    description: 'Interactive REPL with logic profile and visualization',
    cliCommand: 'pnpm senars demo playground --profile logic --web-ui --visualize',
    uiUrl: '/repl',
    defaultDurationSec: 90,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    steps: [
      { id: 'start', label: 'Start REPL', durationSec: 3, action: 'mark' },
      { id: 'load-tutorial', label: 'Load basics tutorial', durationSec: 5, action: 'click', selector: '[data-tutorial="basics"]' },
      { id: 'run-query', label: 'Run sample query', durationSec: 10, action: 'type', selector: '[data-repl-input]', text: '(AND bird robin)' },
      { id: 'show-graph', label: 'Show concept graph', durationSec: 20, action: 'wait' },
      { id: 'inspect-truth', label: 'Inspect truth values', durationSec: 15, action: 'click', selector: '[data-concept-node]' },
      { id: 'switch-profile', label: 'Switch to coprocessor profile', durationSec: 10, action: 'click', selector: '[data-profile="coprocessor"]' },
      { id: 'run-embedding', label: 'Run embedding query', durationSec: 15, action: 'type', selector: '[data-repl-input]', text: '(SIMILAR cat dog)' },
      { id: 'final-graph', label: 'Show final graph state', durationSec: 12, action: 'wait' },
    ],
    assertions: [
      {
        id: 'graph-updates',
        description: 'Graph canvas is visible and updates',
        severity: 'error',
        check: async (page: Page) => {
          return await page.locator('[data-graph-canvas]').isVisible();
        },
      },
      {
        id: 'inspector-truth-values',
        description: 'Inspector shows truth values with percentages',
        severity: 'error',
        check: async (page: Page) => {
          const text = await page.locator('[data-inspector] .truth').textContent();
          return text !== null && text.includes('%');
        },
      },
      {
        id: 'no-js-errors',
        description: 'No JavaScript errors',
        severity: 'error',
        check: async (_page: Page, _consoleErrors: string[], jsErrors: string[]) => {
          return jsErrors.length === 0;
        },
      },
    ],
  },

  observe: {
    id: 'observe',
    name: 'Observe Program Run',
    description: 'Observe derivation correctness with UI and console recording',
    cliCommand: 'pnpm senars observe run --program derivation_correctness --surfaces console,ui --ui-url http://localhost:3000',
    uiUrl: '/observe/runs',
    defaultDurationSec: 180,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    steps: [
      { id: 'start', label: 'Start observe run', durationSec: 3, action: 'mark' },
      { id: 'program-load', label: 'Program loads', durationSec: 10, action: 'wait' },
      { id: 'derivation-start', label: 'Derivation begins', durationSec: 30, action: 'wait' },
      { id: 'verdict', label: 'Verdict displayed', durationSec: 10, action: 'wait' },
      { id: 'tour-steps', label: 'Tour steps generated', durationSec: 10, action: 'wait' },
      { id: 'artifacts', label: 'Artifacts available', durationSec: 5, action: 'wait' },
    ],
    assertions: [
      {
        id: 'verdict-displayed',
        description: 'Verdict is displayed',
        severity: 'error',
        check: async (page: Page) => {
          return await page.locator('[data-verdict]').isVisible();
        },
      },
      {
        id: 'tour-generated',
        description: 'Tour steps are generated',
        severity: 'error',
        check: async (page: Page) => {
          const count = await page.locator('[data-tour-steps]').count();
          return count > 0;
        },
      },
      {
        id: 'no-console-errors',
        description: 'No console errors',
        severity: 'warning',
        check: async (_page: Page, consoleErrors: string[]) => {
          return consoleErrors.length === 0;
        },
      },
    ],
  },

  dashboard: {
    id: 'dashboard',
    name: 'Dashboard Overview',
    description: 'System dashboard with live widgets',
    cliCommand: '',
    uiUrl: '/dashboard',
    defaultDurationSec: 60,
    resolution: { width: 1280, height: 720 },
    fps: 30,
    steps: [
      { id: 'start', label: 'Open dashboard', durationSec: 3, action: 'mark' },
      { id: 'widgets-load', label: 'Widgets load with data', durationSec: 15, action: 'wait' },
      { id: 'interact-widget', label: 'Interact with widget', durationSec: 10, action: 'click', selector: '[data-widget]' },
      { id: 'real-time-update', label: 'Observe real-time updates', durationSec: 20, action: 'wait' },
      { id: 'final-state', label: 'Capture final state', durationSec: 12, action: 'wait' },
    ],
    assertions: [
      {
        id: 'widgets-update',
        description: 'Widgets show numeric data',
        severity: 'error',
        check: async (page: Page) => {
          const count = await page.locator('[data-widget]').filter({ hasText: /\d/ }).count();
          return count > 0;
        },
      },
      {
        id: 'no-js-errors',
        description: 'No JavaScript errors',
        severity: 'error',
        check: async (_page: Page, _consoleErrors: string[], jsErrors: string[]) => {
          return jsErrors.length === 0;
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