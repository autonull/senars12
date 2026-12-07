/**
 * `senars demo create` — Interactive tour creation wizard.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseFlags } from '@senars/util/cli';
import { clamp } from '@senars/util/numeric';
import type { CommandModule } from '../../lib/cli';
import { type HelpSection, standardSections } from '../../lib/cli-utils';
import { runEntrypoint } from '../../lib/fatal-error';
import { getDemoRoot } from './lib/paths';
import {
  ASSERTION_TEMPLATES,
  getAllAssertionTemplateIds,
  getAllTourTemplateIds,
  getAssertionTemplate,
  getTourTemplate,
  TOUR_TEMPLATES,
  type TourAssertion,
  type TourConfig,
  type TourStep,
} from './lib/templates';

const ROOT = getDemoRoot(import.meta.url);

async function prompt(
  rl: ReturnType<typeof createInterface>,
  question: string,
  defaultValue?: string
): Promise<string> {
  const suffix = defaultValue ? ` [${defaultValue}]` : '';
  const answer = await rl.question(`${question}${suffix}: `);
  return answer || (defaultValue ?? '');
}

async function promptSelect(
  rl: ReturnType<typeof createInterface>,
  question: string,
  options: string[],
  defaultIndex = 0
): Promise<string> {
  console.log(question);
  options.forEach((opt, i) => {
    console.log(`  ${i + 1}. ${opt}${i === defaultIndex ? ' (default)' : ''}`);
  });
  const answer = await rl.question('Select: ');
  const idx = answer ? parseInt(answer, 10) - 1 : defaultIndex;
  return options[clamp(idx, 0, options.length - 1)];
}

async function promptConfirm(
  rl: ReturnType<typeof createInterface>,
  question: string,
  defaultValue = true
): Promise<boolean> {
  const suffix = defaultValue ? ' [Y/n]' : ' [y/N]';
  const answer = await rl.question(`${question}${suffix}: `).then((a) => a.toLowerCase());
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
    const templateName = await promptSelect(rl, '\nSelect template:', getAllTourTemplateIds(), 0);
    config = { ...config, ...getTourTemplate(templateName)! };
    console.log(`\nUsing template: ${templateName}`);
  }

  // CLI Command
  config.cliCommand = await prompt(
    rl,
    '\nCLI Command (empty for UI-only)',
    config.cliCommand ?? ''
  );

  // UI URL
  config.uiUrl = await prompt(rl, 'UI URL (path)', config.uiUrl ?? '/');

  // Resolution
  const resolutionPreset = await promptSelect(
    rl,
    '\nResolution preset:',
    ['1280x720 (HD)', '1920x1080 (Full HD)', '854x480 (Draft)', 'Custom'],
    0
  );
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
  config.defaultDurationSec = parseInt(
    await prompt(rl, 'Default Duration (seconds)', String(config.defaultDurationSec ?? 60)),
    10
  );

  // Steps
  console.log('\n📝 Define Tour Steps (empty step ID to finish)');
  const steps: TourStep[] = [];
  let stepNum = 1;
  while (true) {
    console.log(`\n--- Step ${stepNum} ---`);
    const stepId = await prompt(rl, 'Step ID (empty to finish)');
    if (!stepId) break;

    const label = await prompt(rl, 'Label', stepId);
    const action = await promptSelect(
      rl,
      'Action:',
      ['wait', 'click', 'type', 'navigate', 'mark'],
      0
    );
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
      const builtinId = await promptSelect(rl, 'Select built-in:', getAllAssertionTemplateIds(), 0);
      const builtin = getAssertionTemplate(builtinId)!;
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
    if (!assertion.id || !assertion.check)
      errors.push(`Assertion missing id or check: ${assertion.id}`);
  }

  if (errors.length > 0) {
    console.log('\n❌ Validation Errors:');
    for (const e of errors) console.log(`  - ${e}`);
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
