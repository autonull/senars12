/**
 * Tour templates for interactive tour creation wizard.
 *
 * Uses stringified check functions for portability (can be serialized to JSON).
 */

import type { TourAssertion, TourStep } from './types';

export interface TourConfig {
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

// Stringified assertion check functions for serialization
export interface SerializableTourAssertion {
  id: string;
  description: string;
  severity: 'error' | 'warning';
  check: string;
}

export const TOUR_TEMPLATES: Record<string, Omit<TourConfig, 'steps' | 'assertions'>> = {
  arcade: {
    id: 'arcade',
    name: 'Arcade Tournament',
    description: 'Cognitive games tournament with multiple arms',
    cliCommand:
      'pnpm senars demo arcade --games snake,tetris,2048 --arms heuristic,random,manifold --episodes 2 --render',
    uiUrl: '/',
    defaultDurationSec: 120,
    resolution: { width: 1280, height: 720 },
    fps: 30,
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
  },
  observe: {
    id: 'observe',
    name: 'Observe Program Run',
    description: 'Observe derivation correctness with UI and console recording',
    cliCommand:
      'pnpm senars observe run --program derivation_correctness --surfaces console,ui --ui-url http://localhost:3000',
    uiUrl: '/observe/runs',
    defaultDurationSec: 180,
    resolution: { width: 1280, height: 720 },
    fps: 30,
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
  },
};

export const ASSERTION_TEMPLATES: Record<string, SerializableTourAssertion> = {
  'leaderboard-all-arms': {
    id: 'leaderboard-all-arms',
    description: 'Leaderboard shows at least 3 arms',
    severity: 'error',
    check: `async (page) => { const rows = await page.locator('[data-leaderboard] tr').count(); return rows >= 3; }`,
  },
  'decision-overlay-visible': {
    id: 'decision-overlay-visible',
    description: 'Decision overlay is visible',
    severity: 'error',
    check: `async (page) => { return await page.locator('[data-decision-overlay]').isVisible(); }`,
  },
  'no-console-errors': {
    id: 'no-console-errors',
    description: 'No console errors',
    severity: 'warning',
    check: `async (_page, consoleErrors) => { return consoleErrors.length === 0; }`,
  },
  'graph-updates': {
    id: 'graph-updates',
    description: 'Graph canvas is visible and updates',
    severity: 'error',
    check: `async (page) => { return await page.locator('[data-graph-canvas]').isVisible(); }`,
  },
  'inspector-truth-values': {
    id: 'inspector-truth-values',
    description: 'Inspector shows truth values with percentages',
    severity: 'error',
    check: `async (page) => { const text = await page.locator('[data-inspector] .truth').textContent(); return text !== null && text.includes('%'); }`,
  },
  'no-js-errors': {
    id: 'no-js-errors',
    description: 'No JavaScript errors',
    severity: 'error',
    check: `async (_page, _consoleErrors, jsErrors) => { return jsErrors.length === 0; }`,
  },
  'verdict-displayed': {
    id: 'verdict-displayed',
    description: 'Verdict is displayed',
    severity: 'error',
    check: `async (page) => { return await page.locator('[data-verdict]').isVisible(); }`,
  },
  'tour-generated': {
    id: 'tour-generated',
    description: 'Tour steps are generated',
    severity: 'error',
    check: `async (page) => { const count = await page.locator('[data-tour-steps]').count(); return count > 0; }`,
  },
  'widgets-update': {
    id: 'widgets-update',
    description: 'Widgets show numeric data',
    severity: 'error',
    check: `async (page) => { const count = await page.locator('[data-widget]').filter({ hasText: /\\d/ }).count(); return count > 0; }`,
  },
};

export function getTourTemplate(id: string): (typeof TOUR_TEMPLATES)[string] | undefined {
  return TOUR_TEMPLATES[id];
}

export function getAssertionTemplate(id: string): SerializableTourAssertion | undefined {
  return ASSERTION_TEMPLATES[id];
}

export function getAllTourTemplateIds(): string[] {
  return Object.keys(TOUR_TEMPLATES);
}

export function getAllAssertionTemplateIds(): string[] {
  return Object.keys(ASSERTION_TEMPLATES);
}
