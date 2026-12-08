/**
 * `senars doctor` — Health check and diagnostic commands.
 */

import type { CommandModule } from '../../lib/cli';
import { registerCommand } from '../../lib/cli';
import { doctorBenchModule } from './bench';
import { doctorCheckModule } from './check';
import { doctorReportModule } from './report';
import { doctorStatusModule } from './status';
import { doctorTuneModule } from './tune';

// Register doctor subcommands
registerCommand('doctor check', doctorCheckModule);
registerCommand('doctor status', doctorStatusModule);
registerCommand('doctor report', doctorReportModule);
registerCommand('doctor tune', doctorTuneModule);
registerCommand('doctor bench', doctorBenchModule);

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
  subcommands: new Map([
    ['check', doctorCheckModule],
    ['status', doctorStatusModule],
    ['report', doctorReportModule],
    ['tune', doctorTuneModule],
    ['bench', doctorBenchModule],
  ]),
};
