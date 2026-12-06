/**
 * `senars connection` — Connection management commands.
 */

import type { CommandModule } from '../../lib/cli';
import { type HelpSection, standardSections } from '../../lib/cli-utils';
import { createStubModule } from '../../lib/command-base';
import { runEntrypoint } from '../../lib/fatal-error';

export const connectionModule: CommandModule = createStubModule(
  'connection',
  'https://github.com/senars/senars/issues/XXX'
);

// Allow direct execution for testing
if (import.meta.url === `file://${process.argv[1]}`) {
  const { runCLI } = await import('../../lib/cli-utils');
  runCLI(connectionModule.main, { sections: connectionModule.sections, version: '0.0.0' });
}
