/**
 * `senars config` — Configuration commands (validate, get, set, list).
 *
 * Light group module (TODO17 S3): subcommand modules are lazy-loaded by
 * the router from the manifest's subcommand paths — importing this index
 * pulls no subcommand graph.
 */

import type { CommandModule } from '../../lib/cli';

export const configModule: CommandModule = {
  main: async () => {
    console.error('Usage: senars config <validate|get|set|list>');
    process.exit(1);
  },
  sections: [
    {
      title: 'Usage',
      lines: ['senars config <validate|get|set|list> [options]'],
    },
    {
      title: 'Subcommands',
      lines: [
        '  validate    Validate configuration file',
        '  get         Get configuration value',
        '  set         Set configuration value',
        '  list        List effective configuration',
      ],
    },
  ],
  subcommands: new Map(), // populated by router lazy loading
};
