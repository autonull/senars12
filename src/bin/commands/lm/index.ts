/**
 * `senars lm` — LM management commands.
 */

import type { CommandModule } from '../../lib/cli';
import { runCommandModule } from '../../lib/cli-utils';
import { createStubModule } from '../../lib/command-base';

export const lmModule: CommandModule = createStubModule(
  'lm',
  'https://github.com/senars/senars/issues/XXX'
);

// Allow direct execution for testing
runCommandModule(import.meta.url, lmModule);
