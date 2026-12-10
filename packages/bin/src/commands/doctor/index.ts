/**
 * `senars doctor` — Health check and diagnostic commands.
 *
 * Light group module (TODO17 S3): subcommand modules are lazy-loaded by
 * the router from the manifest's subcommand paths — importing this index
 * pulls no subcommand graph.
 */

import type { CommandModule } from '../../lib/cli';

export const doctorModule: CommandModule = {
  main: async () => {
    console.error('Usage: senars doctor <check|status|report|tune|bench>');
    process.exit(1);
  },
  sections: [
    {
      title: 'Usage',
      lines: ['senars doctor <check|status|report|tune|bench> [options]'],
    },
    {
      title: 'Subcommands',
      lines: [
        '  check    Run onboarding health check',
        '  status   Show quick system status',
        '  report   Generate comprehensive diagnostic report',
        '  tune     Run self-tuning optimization',
        '  bench    Run micro-benchmarks',
      ],
    },
  ],
  subcommands: new Map(), // populated by router lazy loading
};
