/**
 * `senars dialogue` — Dialogue management commands.
 */

import type { CommandModule } from '../../lib/cli';
import { runCommandModule } from '../../lib/cli-utils';
import { createStubModule } from '../../lib/command-base';

export const dialogueModule: CommandModule = createStubModule(
  'dialogue',
  'https://github.com/senars/senars/issues/XXX'
);

// Allow direct execution for testing
runCommandModule(import.meta.url, dialogueModule);
