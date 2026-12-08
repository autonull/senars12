/**
 * `senars runtime` — Runtime commands.
 */

import type { CommandModule } from '../../lib/cli';
import { runCommandModule } from '../../lib/cli-utils';
import { createStubModule } from '../../lib/command-base';

export const runtimeModule: CommandModule = createStubModule(
  'runtime',
  'https://github.com/senars/senars/issues/XXX'
);

// Allow direct execution for testing
runCommandModule(import.meta.url, runtimeModule);
