import type { Flags } from '@senars/util/cli';
import { generateTour, renderTourMarkdown, saveTour, saveTourMarkdown } from '../tour.js';
import { Paths } from '../bundle.js';
import { fail } from './helpers.js';
import { join } from 'node:path';

export async function cmdTour(flags: Flags): Promise<number> {
  const runId = flags.positional.shift();
  const format = flags.str('--format', '') || flags.str('-f', '') || 'markdown';
  const output = flags.str('--output', '') || flags.str('-o', '');
  if (!runId) return fail('Error: runId required');

  try {
    console.log(`Generating tour for run: ${runId}`);
    const tour = await generateTour(runId);

    if (format === 'json') {
      const outPath = output || join(Paths.generatedTours, `${tour.runId}-tour.json`);
      await saveTour(tour, outPath);
      console.log(`Tour saved to: ${outPath}`);
    } else {
      const markdown = await renderTourMarkdown(tour);
      const outPath = output || join(Paths.generatedTours, `${tour.runId}-tour.md`);
      await saveTourMarkdown(markdown, tour.runId, outPath);
      console.log(`Tour saved to: ${outPath}`);
    }
    console.log(`\nSummary: ${tour.summary.split('\n')[0]}`);
    console.log(`Steps: ${tour.steps.length}`);
    return 0;
  } catch (error) {
    return fail(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export const tourCommand = {
  name: 'tour',
  description: 'Generate narrative tour from run',
  usage: 'senars observe tour <runId> [--format json|markdown] [--output <path>]',
  execute: cmdTour,
};