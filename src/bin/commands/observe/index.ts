import type { CommandModule, CommonFlags } from '../lib/cli';
import { observeCLI } from '@senars/observe/cli';
import { getCommands } from '@senars/observe/commands';

async function createDeps() {
  const { createNAR } = await import('@senars/nar');
  const { createAgent } = await import('@senars/agent');
  const { createLMService } = await import('@senars/lm');

  const nar = await createNAR();
  const lmService = await createLMService();
  const agent = await createAgent({ nar, lmService });

  return {
    nar,
    episodicMemory: agent.episodicMemory,
    rlfpLearner: agent.rlfpLearner,
    lmService,
  };
}

function createObserveSubcommand(name: string, description: string, usage: string): CommandModule {
  return {
    name,
    description,
    sections: [{ title: name, lines: [usage] }],
    main: async (_flags: CommonFlags, _positional: string[]) => {
      // Reconstruct full argv from process.argv for observeCLI which does its own flag parsing
      const argv = process.argv.slice(2); // Remove 'node' and script path
      // Find the 'observe' command and take everything after it
      const observeIndex = argv.indexOf('observe');
      const subcommandArgv = observeIndex >= 0 ? argv.slice(observeIndex + 1) : argv;
      
      const deps = await createDeps();
      const exitCode = await observeCLI(subcommandArgv, { deps });
      process.exitCode = exitCode;
    },
  };
}

const observeSubcommands = new Map<string, CommandModule>();
const commands = getCommands();
for (const [name, cmd] of commands) {
  observeSubcommands.set(name, createObserveSubcommand(name, cmd.description, cmd.usage));
}

export const observeModule: CommandModule = {
  name: 'observe',
  description: 'Self-observation & repair loop',
  sections: [
    {
      title: 'observe',
      lines: [
        '  list                    List available observe programs',
        '  run --program <id>      Run a program with observation',
        '  record --command <cmd>  Record any command (debugging/education)',
        '  review <runId>          Review a run bundle',
        '  verify --task <file>    Verify a repair task in shadow worktree',
        '  diff <runA> <runB>      Compare two runs',
        '  bisect --program <id>   Bisect regression',
        '  promote <runId>         Promote verified fix to regression fixture',
        '  export <runId>          Export bundle to GIF/webm/cast/report',
        '  replay <runId>          Replay console cast or serve video',
        '  drift <runId>           Analyze drift between runs',
        '  tour <runId>            Generate tour from run',
        '  vgate <sub>             Run validation gates (replay|promote|perf|drift|audit|all)',
        '  metrics <start|stop>    Manage Prometheus metrics HTTP server',
      ],
    },
  ],
  main: async () => {
    console.error('Usage: senars observe <list|run|record|review|verify|diff|bisect|promote|export|replay|drift|tour> [options]');
    process.exit(1);
  },
  subcommands: observeSubcommands,
};