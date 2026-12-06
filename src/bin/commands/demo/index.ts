/**
 * `senars demo` — Demo commands (playground, arcade, benchmark, imagine, record, diff).
 */

import type { CommandModule } from '../../lib/cli';
import { registerCommand } from '../../lib/cli';
import { demoArcadeModule } from './arcade';
import { demoBenchmarkModule } from './benchmark';
import { demoCreateModule } from './create';
import { demoDiffModule } from './diff';
import { demoEditModule } from './edit';
import { demoImagineModule } from './imagine';
import { demoListModule } from './list';
import { demoPlaygroundModule } from './playground';
import { demoRecordModule } from './record';
import { demoReplayModule } from './replay';

// Register demo subcommands
registerCommand('demo playground', demoPlaygroundModule);
registerCommand('demo arcade', demoArcadeModule);
registerCommand('demo benchmark', demoBenchmarkModule);
registerCommand('demo imagine', demoImagineModule);
registerCommand('demo record', demoRecordModule);
registerCommand('demo edit', demoEditModule);
registerCommand('demo diff', demoDiffModule);
registerCommand('demo replay', demoReplayModule);
registerCommand('demo list', demoListModule);
registerCommand('demo create', demoCreateModule);

export const demoModule: CommandModule = {
  main: async () => {
    console.error(
      'Usage: senars demo <playground|arcade|benchmark|imagine|record|edit|diff|replay|list|create>'
    );
    process.exit(1);
  },
  sections: [
    {
      title: 'Usage',
      lines: [
        'senars demo <playground|arcade|benchmark|imagine|record|edit|diff|replay|list|create> [options]',
      ],
    },
    {
      title: 'Subcommands',
      lines: [
        '  playground    Interactive REPL with tutorials',
        '  arcade        Cognitive games as stress tests',
        '  benchmark     Standardized performance benchmarks',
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
  subcommands: new Map([
    ['playground', demoPlaygroundModule],
    ['arcade', demoArcadeModule],
    ['benchmark', demoBenchmarkModule],
    ['imagine', demoImagineModule],
    ['record', demoRecordModule],
    ['edit', demoEditModule],
    ['diff', demoDiffModule],
    ['replay', demoReplayModule],
    ['list', demoListModule],
    ['create', demoCreateModule],
  ]),
};
