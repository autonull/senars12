/**
 * `senars completion` — Generate shell completions (stub).
 */

import type { CommandModule } from '../lib/cli';
import { type HelpSection, runCommandModule, standardSections } from '../lib/cli-utils';
import { createStubModule } from '../lib/command-base';

export const sections: HelpSection[] = [
  standardSections.usage('senars completion', 'Generate shell completions'),
  {
    title: 'Status',
    lines: ['⚠️  Command not yet implemented'],
  },
];

export const completionModule: CommandModule = createStubModule(
  'completion',
  'https://github.com/senars/senars/issues/XXX'
);

runCommandModule(import.meta.url, completionModule);
