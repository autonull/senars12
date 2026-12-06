/**
 * `senars runtime` — Runtime commands.
 */

import type { CommandModule } from '../../lib/cli';
import { type HelpSection, standardSections } from '../../lib/cli-utils';
import { createStubModule } from '../../lib/command-base';
import { runEntrypoint } from '../../lib/fatal-error';

export const runtimeModule: CommandModule = createStubModule(
  'runtime',
  'https://github.com/senars/senars/issues/XXX'
);

// Allow direct execution for testing
if (import.meta.url === `file://${process.argv[1]}`) {
  const { runCLI } = await import('../../lib/cli-utils');
  runCLI(runtimeModule.main, { sections: runtimeModule.sections, version: '0.0.0' });
}
