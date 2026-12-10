/**
 * `senars memory` — Memory management commands (inspect, export, import).
 *
 * Light group module (TODO17 S3): subcommand modules are lazy-loaded by
 * the router from the manifest's subcommand paths — importing this index
 * pulls no subcommand graph.
 */

import type { CommandModule } from '../../lib/cli';

export const memoryModule: CommandModule = {
  main: async () => {
    console.error('Usage: senars memory <inspect|export|import>');
    process.exit(1);
  },
  sections: [
    {
      title: 'Usage',
      lines: ['senars memory <inspect|export|import> [options]'],
    },
    {
      title: 'Subcommands',
      lines: [
        '  inspect    Inspect memory (concepts, beliefs, episodes)',
        '  export     Export memory to file',
        '  import     Import memory from file',
      ],
    },
  ],
  subcommands: new Map(), // populated by router lazy loading
};
