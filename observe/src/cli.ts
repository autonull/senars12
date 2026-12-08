import type { Flags } from '@senars/util/cli';
import { parseFlags } from '@senars/util/cli';
import { getCommands, observeHelp } from './commands/index.js';

export interface ObserveCLIOptions {
  deps: any;
}

export async function observeCLI(argv: string[], options: ObserveCLIOptions): Promise<number> {
  const flags = parseFlags(argv);
  const subcommand = flags.positional.shift() as string | undefined;

  if (!subcommand || subcommand === 'help') {
    return showHelp(0);
  }

  const cmd = getCommands().get(subcommand);
  if (!cmd) {
    console.error(`Unknown command: ${subcommand}`);
    return showHelp(1);
  }

  return cmd.execute(flags, options);
}

function showHelp(exitCode: number): number {
  console.log(observeHelp());
  return exitCode;
}
