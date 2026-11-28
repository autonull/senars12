import type { Flags } from '@senars/util/cli';
import type { ObserveCLIOptions } from './cli.js';
interface CommandHandler {
    execute: (flags: Flags, options: ObserveCLIOptions) => Promise<number>;
    usage: string;
    description: string;
}
export declare function getCommands(): Map<string, CommandHandler>;
export declare function observeHelp(): string;
export {};
//# sourceMappingURL=commands.d.ts.map