/**
 * `senars self-report` — Print cognitive state (stub).
 */

import type { CommandModule } from '../lib/cli';
import { type HelpSection, runCommandModule, standardSections } from '../lib/cli-utils';
import { createStubModule } from '../lib/command-base';

export const sections: HelpSection[] = [
  standardSections.usage('senars self-report', 'Print cognitive state'),
  {
    title: 'Status',
    lines: ['⚠️  Command not yet implemented'],
  },
];

export const selfReportModule: CommandModule = createStubModule(
  'self-report',
  'https://github.com/senars/senars/issues/XXX'
);

runCommandModule(import.meta.url, selfReportModule);
