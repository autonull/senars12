/**
 * `senars profile` — Profile management commands.
 */

import type { CommandModule } from '../../lib/cli';
import { runCommandModule } from '../../lib/cli-utils';
import { createStubModule } from '../../lib/command-base';

export const profileModule: CommandModule = createStubModule(
  'profile',
  'https://github.com/senars/senars/issues/XXX'
);

// Allow direct execution for testing
runCommandModule(import.meta.url, profileModule);
