/**
 * `senars edge` — Edge worker commands (run).
 *
 * Light group module (TODO17 S3): subcommand modules are lazy-loaded by
 * the router from the manifest's subcommand paths — importing this index
 * pulls no subcommand graph.
 */

import type { CommandModule } from '../../lib/cli';

export const edgeModule: CommandModule = {
  main: async () => {
    console.error('Usage: senars edge <run>');
    process.exit(1);
  },
  sections: [
    {
      title: 'Usage',
      lines: ['senars edge <run> [options]'],
    },
    {
      title: 'Subcommands',
      lines: ['  run    Run edge worker'],
    },
  ],
  subcommands: new Map(), // populated by router lazy loading
};
