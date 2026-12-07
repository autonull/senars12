/**
 * `senars imagine` — Run imagine pipeline (stub).
 */

import type { CommandModule } from '../lib/cli';
import { type HelpSection, runCommandModule, standardSections } from '../lib/cli-utils';
import { createStubModule } from '../lib/command-base';

export const sections: HelpSection[] = [
  standardSections.usage('senars imagine', 'Run imagine pipeline'),
  {
    title: 'Status',
    lines: ['⚠️  Command not yet implemented'],
  },
];

export const imagineModule: CommandModule = createStubModule(
  'imagine',
  'https://github.com/senars/senars/issues/XXX'
);

runCommandModule(import.meta.url, imagineModule);
