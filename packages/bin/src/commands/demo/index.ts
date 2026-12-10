/**
 * `senars demo` — Demo commands (imagine, record, edit, diff, replay, list, create).
 *
 * Light group module (TODO17 S3): subcommand modules are lazy-loaded by
 * the router from the manifest's subcommand paths — importing this index
 * pulls no subcommand graph.
 */

import type { CommandModule } from '../../lib/cli';

export const demoModule: CommandModule = {
  main: async () => {
    console.error('Usage: senars demo <imagine|record|edit|diff|replay|list|create>');
    process.exit(1);
  },
  sections: [
    {
      title: 'Usage',
      lines: ['senars demo <imagine|record|edit|diff|replay|list|create> [options]'],
    },
    {
      title: 'Subcommands',
      lines: [
        '  imagine       Cognitive treadmill / scenario generation',
        '  record        Record video tours for demos/regression',
        '  edit          Trim a recorded take to its marks at the final frame rate',
        '  diff          Compare demo recordings between baseline and current',
        '  replay        Replay recorded demo tours',
        '  list          List available tours and recorded runs',
        '  create        Create custom demo tours (interactive wizard)',
      ],
    },
  ],
  subcommands: new Map(), // populated by router lazy loading
};
