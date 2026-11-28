/**
 * `senars demo create` — Interactive tour creation wizard.
 */

import { runEntrypoint } from '../../lib/fatal-error';
import { standardSections, type HelpSection } from '../../lib/cli-utils';
import type { CommandModule } from '../../lib/cli';
import { parseFlags } from '@senars/util/cli';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '../../../..');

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
  description: string;
  severity: 'error' | 'warning';
  // Stored as stringified function for portability
  check: string;
}

const TOUR_TEMPLATES = {
  arcade: {
    id: 'arcade',
    name: 'Arcade Tournament',
    description: 'Cognitive games tournament with multiple arms',
    cliCommand: 'pnpm senars demo arcade --games snake,tetris,2048 --arms heuristic,random,manifold --episodes 2 --render',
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
    cliCommand: 'pnpm senars observe run --program derivation_correctness --surfaces console,ui --ui-url http://localhost:3000',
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

const ASSERTION_TEMPLATES = {
  'leaderboard-all-arms': {
    id: 'leaderboard-all-arms',
    description: 'Leaderboard shows at least 3 arms',
    severity: 'error' as const,
    check: `async (page) => { const rows = await page.locator('[data-leaderboard] tr').count(); return rows >= 3; }`,
  },
  'decision-overlay-visible': {
    id: 'decision-overlay-visible',
    description: 'Decision overlay is visible',
    severity: 'error' as const,
    check: `async (page) => { return await page.locator('[data-decision-overlay]').isVisible(); }`,
  },
  'no-console-errors': {
    id: 'no-console-errors',
    description: 'No console errors',
    severity: 'warning' as const,
    check: `async (_page, consoleErrors) => { return consoleErrors.length === 0; }`,
  },
  'graph-updates': {
    id: 'graph-updates',
    description: 'Graph canvas is visible and updates',
    severity: 'error' as const,
    check: `async (page) => { return await page.locator('[data-graph-canvas]').isVisible(); }`,
  },
  'inspector-truth-values': {
    id: 'inspector-truth-values',
    description: 'Inspector shows truth values with percentages',
    severity: 'error' as const,
    check: `async (page) => { const text = await page.locator('[data-inspector] .truth').textContent(); return text !== null && text.includes('%'); }`,
  },
  'no-js-errors': {
    id: 'no-js-errors',
    description: 'No JavaScript errors',
    severity: 'error' as const,
    check: `async (_page, _consoleErrors, jsErrors) => { return jsErrors.length === 0; }`,
  },
  'verdict-displayed': {
    id: 'verdict-displayed',
    description: 'Verdict is displayed',
    severity: 'error' as const,
    check: `async (page) => { return await page.locator('[data-verdict]').isVisible(); }`,
  },
  'tour-generated': {
    id: 'tour-generated',
    description: 'Tour steps are generated',
    severity: 'error' as const,
    check: `async (page) => { const count = await page.locator('[data-tour-steps]').count(); return count > 0; }`,
  },
  'widgets-update': {
    id: 'widgets-update',
    description: 'Widgets show numeric data',
    severity: 'error' as const,
    check: `async (page) => { const count = await page.locator('[data-widget]').filter({ hasText: /\\d/ }).count(); return count > 0; }`,
  },
};

async function prompt(rl: ReturnType<typeof createInterface>, question: string, defaultValue?: string): Promise<string> {
  const suffix = defaultValue ? ` [${defaultValue}]` : '';
  const answer = await rl.question(`${question}${suffix}: `);
  return answer || (defaultValue ?? '');
}

async function promptSelect(rl: ReturnType<typeof createInterface>, question: string, options: string[], defaultIndex = 0): Promise<string> {
  console.log(question);
  options.forEach((opt, i) => {
    console.log(`  ${i + 1}. ${opt}${i === defaultIndex ? ' (default)' : ''}`);
  });
  const answer = await rl.question('Select: ');
  const idx = answer ? parseInt(answer, 10) - 1 : defaultIndex;
  return options[Math.max(0, Math.min(idx, options.length - 1))];
}

async function promptConfirm(rl: ReturnType<typeof createInterface>, question: string, defaultValue = true): Promise<boolean> {
  const suffix = defaultValue ? ' [Y/n]' : ' [y/N]';
  const answer = await rl.question(`${question}${suffix}: `).then(a => a.toLowerCase());
  if (!answer) return defaultValue;
  return answer === 'y' || answer === 'yes';
}

async function interactiveCreate(): Promise<TourConfig> {
  const rl = createInterface({ input: stdin, output: stdout });

  console.log('\n🎬 Interactive Tour Creator');
  console.log('═'.repeat(50));

  // Tour ID
  const id = await prompt(rl, 'Tour ID (lowercase, no spaces)', 'my-tour');
  const name = await prompt(rl, 'Tour Name', 'Custom Demo');
  const description = await prompt(rl, 'Description', 'Custom demo tour');

  // Template or custom
  const useTemplate = await promptConfirm(rl, '\nUse a template as starting point?', true);
  let config: Partial<TourConfig> = { id, name, description };

  if (useTemplate) {
    const templateName = await promptSelect(rl, '\nSelect template:', Object.keys(TOUR_TEMPLATES), 0);
    config = { ...config, ...TOUR_TEMPLATES[templateName as keyof typeof TOUR_TEMPLATES] };
    console.log(`\nUsing template: ${templateName}`);
  }

  // CLI Command
  config.cliCommand = await prompt(rl, '\nCLI Command (empty for UI-only)', config.cliCommand ?? '');

  // UI URL
  config.uiUrl = await prompt(rl, 'UI URL (path)', config.uiUrl ?? '/');

  // Resolution
  const resolutionPreset = await promptSelect(rl, '\nResolution preset:', ['1280x720 (HD)', '1920x1080 (Full HD)', '854x480 (Draft)', 'Custom'], 0);
  if (resolutionPreset === 'Custom') {
    const width = parseInt(await prompt(rl, 'Width', '1280'), 10);
    const height = parseInt(await prompt(rl, 'Height', '720'), 10);
    config.resolution = { width, height };
  } else {
    const [width, height] = resolutionPreset.split('x').map(Number);
    config.resolution = { width, height };
  }

  // FPS
  config.fps = parseInt(await prompt(rl, 'FPS', String(config.fps ?? 30)), 10);

  // Default Duration
  config.defaultDurationSec = parseInt(await prompt(rl, 'Default Duration (seconds)', String(config.defaultDurationSec ?? 60)), 10);

  // Steps
  console.log('\n📝 Define Tour Steps (empty step ID to finish)');
  const steps: TourStep[] = [];
  let stepNum = 1;
  while (true) {
    console.log(`\n--- Step ${stepNum} ---`);
    const stepId = await prompt(rl, 'Step ID (empty to finish)');
    if (!stepId) break;

    const label = await prompt(rl, 'Label', stepId);
    const action = await promptSelect(rl, 'Action:', ['wait', 'click', 'type', 'navigate', 'mark'], 0);
    const durationSec = parseInt(await prompt(rl, 'Duration (seconds)', '5'), 10);

    const step: TourStep = { id: stepId, label, durationSec, action };

    if (action === 'click' || action === 'type') {
      step.selector = await prompt(rl, 'CSS Selector');
    }
    if (action === 'type') {
      step.text = await prompt(rl, 'Text to type');
    }
    if (action === 'navigate') {
      step.url = await prompt(rl, 'URL');
    }

    steps.push(step);
    stepNum++;
  }

  if (steps.length === 0) {
    steps.push({ id: 'start', label: 'Start', durationSec: 3, action: 'mark' });
  }
  config.steps = steps;

  // Assertions
  console.log('\n✅ Define Assertions (empty assertion ID to finish)');
  const assertions: TourAssertion[] = [];
  let assertionNum = 1;
  while (true) {
    console.log(`\n--- Assertion ${assertionNum} ---`);
    const useBuiltin = await promptConfirm(rl, 'Use built-in assertion?', true);

    if (useBuiltin) {
      const builtinId = await promptSelect(rl, 'Select built-in:', Object.keys(ASSERTION_TEMPLATES), 0);
      const builtin = ASSERTION_TEMPLATES[builtinId as keyof typeof ASSERTION_TEMPLATES];
      assertions.push(builtin);
      console.log(`Added: ${builtin.id}`);
    } else {
      const assertionId = await prompt(rl, 'Assertion ID (empty to finish)');
      if (!assertionId) break;

      const description = await prompt(rl, 'Description');
      const severity = await promptSelect(rl, 'Severity:', ['error', 'warning'], 0);
      const check = await prompt(rl, 'Check function (JS async function)');

      assertions.push({ id: assertionId, description, severity, check });
    }
    assertionNum++;
  }

  if (assertions.length === 0) {
    assertions.push(ASSERTION_TEMPLATES['no-js-errors']);
  }
  config.assertions = assertions;

  rl.close();

  return config as TourConfig;
}

async function createFromConfig(configPath: string): Promise<TourConfig> {
  const content = readFileSync(configPath, 'utf-8');
  return JSON.parse(content) as TourConfig;
}

async function dryRun(tour: TourConfig): Promise<void> {
  console.log('\n🏃 Dry Run - Tour Configuration');
  console.log('═'.repeat(50));
  console.log(JSON.stringify(tour, null, 2));

  // Validate
  const errors: string[] = [];
  if (!tour.id || !tour.name) errors.push('Tour must have id and name');
  if (tour.steps.length === 0) errors.push('Tour must have at least one step');
  for (const step of tour.steps) {
    if (!step.id || !step.label) errors.push(`Step missing id or label: ${step.id}`);
    if (step.durationSec <= 0) errors.push(`Step duration must be positive: ${step.id}`);
  }
  for (const assertion of tour.assertions) {
    if (!assertion.id || !assertion.check) errors.push(`Assertion missing id or check: ${assertion.id}`);
  }

  if (errors.length > 0) {
    console.log('\n❌ Validation Errors:');
    errors.forEach(e => console.log(`  - ${e}`));
    process.exit(1);
  } else {
    console.log('\n✅ Tour configuration is valid!');
  }
}

const sections: HelpSection[] = [
  standardSections.usage('senars demo create', 'Create custom demo tours'),
  {
    title: 'Options',
    lines: [
      '--interactive          Interactive wizard (default)',
      '--config <file>        Load tour from JSON config file',
      '--output <file>        Output config file (default: stdout)',
      '--dry-run              Validate and show tour without saving',
    ],
  },
  standardSections.examples([
    'senars demo create --interactive',
    'senars demo create --config tour.json --output my-tour.json',
    'senars demo create --config tour.json --dry-run',
  ]),
];

export const demoCreateModule: CommandModule = {
  main: async () => {
    const { has, str, list } = parseFlags();

    const interactive = has('--interactive') || (!has('--config') && !has('--dry-run'));
    const configFile = str('--config');
    const outputFile = str('--output');
    const dryRunFlag = has('--dry-run');

    let tour: TourConfig;

    if (configFile) {
      tour = await createFromConfig(configFile);
    } else if (interactive) {
      tour = await interactiveCreate();
    } else {
      console.error('Error: --interactive or --config required');
      process.exit(1);
    }

    if (dryRunFlag) {
      await dryRun(tour);
      return;
    }

    const output = JSON.stringify(tour, null, 2);

    if (outputFile) {
      writeFileSync(outputFile, output);
      console.log(`\n✅ Tour saved to ${outputFile}`);
    } else {
      console.log('\n📄 Tour Configuration:');
      console.log(output);
    }
  },
  sections,
  subcommands: new Map(),
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const { runCLI } = await import('../../lib/cli-utils');
  runCLI(demoCreateModule.main, { sections: demoCreateModule.sections, version: '0.0.0' });
}