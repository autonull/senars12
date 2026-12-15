import { observeCommandMetas } from '@senars/observe/commands/meta';
import type { CommandModule } from '../../lib/cli';
import type { CommonFlags } from '../../lib/cli-utils';

// Heavy observe graphs (CLI, DI container) load inside main() only, so
// `senars observe --help` pays no runtime cost (TODO17 S3 pattern).
async function createDeps() {
  const { createObserveContainer } = await import('@senars/observe/di-module');
  const { ObserveTokens } = await import('@senars/observe/di-tokens');
  const container = await createObserveContainer();
  return container.resolve(ObserveTokens.ObserveDeps);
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

      const { observeCLI } = await import('@senars/observe/cli');
      const deps = await createDeps();
      const exitCode = await observeCLI(subcommandArgv, { deps });
      process.exitCode = exitCode;
    },
  };
}

const observeSubcommands = new Map<string, CommandModule>();
for (const cmd of observeCommandMetas) {
  observeSubcommands.set(cmd.name, createObserveSubcommand(cmd.name, cmd.description, cmd.usage));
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
        '  view <runId>            Interactive dashboard (overview|rlfp|governance tabs)',
        '  repl <runId>            REPL for bundle inspection',
        '  concept-forge --text    Resolve ambiguous NL to Narsese (human-in-the-loop)',
        '  nightly                 Run every program across seeds against baselines',
      ],
    },
  ],
  main: async () => {
    console.error(
      'Usage: senars observe <list|run|batch|record|review|verify|diff|bisect|promote|promote-batch|export|replay|drift|tour|repair|doctor|view|repl|vgate|metrics|concept-forge> [options]'
    );
    process.exit(1);
  },
  subcommands: observeSubcommands,
};
