/**
 * `senars model` — Model management commands (list, pull, remove).
 *
 * Light group module (TODO17 S3): subcommand modules are lazy-loaded by
 * the router from the manifest's subcommand paths — importing this index
 * pulls no subcommand graph.
 */

import type { CommandModule } from '../../lib/cli';

export const modelModule: CommandModule = {
  main: async () => {
    console.error('Usage: senars model <list|pull|remove>');
    process.exit(1);
  },
  sections: [
    {
      title: 'Usage',
      lines: ['senars model <list|pull|remove> [options]'],
    },
    {
      title: 'Subcommands',
      lines: [
        '  list     List available models',
        '  pull     Pull/download a model',
        '  remove   Remove a model',
      ],
    },
  ],
  subcommands: new Map(), // populated by router lazy loading
};
