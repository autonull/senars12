import { createInterface, type Interface } from 'node:readline';
import { isQuitResult, QUIT_SENTINEL } from '@senars/commands';
import { withDefaults } from '@senars/config';
import { BoundedRing } from '@senars/util/collections';
import { DisposalRegistry } from '@senars/util/disposal';
import { errMsg } from '@senars/util/error';
import { createLogger } from '@senars/util/logger';
import { splitWords } from '@senars/util/text';
import type { ConnectionConfig, ConnectionDeps, IOMessage } from '../types';
import { BaseConnection } from './base';

export interface CLICommand {
  readonly name: string;
  readonly description: string;
  readonly execute: (args: string) => string | Promise<string>;
}

export { QUIT_SENTINEL };

/** Deepest command backlog the REPL holds while the previous command is still running. */
const MAX_QUEUED_COMMANDS = 1000;

interface CLIOptions {
  name: string;
  sendFn: (text: string) => void;
  commands?: CLICommand[];
}

/** What this transport does when configured with nothing at all. */
const CLI_DEFAULTS: CLIOptions = {
  name: 'CLI',
  sendFn: (text) => console.log(text),
};

export class CLIConnection extends BaseConnection {
  override readonly type = 'cli';
  override readonly logger = createLogger({ scope: 'io:cli' });
  private rl: Interface | null = null;
  /** Rebuilt per connect cycle: a disposed registry would take the next cycle's
   *  listeners down with it. */
  private disposal = new DisposalRegistry();
  private readonly sendFn: (text: string) => void;
  private readonly commands: Map<string, CLICommand>;
  private readonly cmdQueue: BoundedRing<() => Promise<void>>;
  private cmdRunning = false;
  private readonly queueIdleResolvers: Array<() => void> = [];

  constructor(config: ConnectionConfig, deps: ConnectionDeps) {
    super(config, deps);
    const { name, sendFn, commands = [] } = withDefaults<CLIOptions>(config.config, CLI_DEFAULTS);
    this.name = name;
    this.sendFn = sendFn;
    this.cmdQueue = new BoundedRing<() => Promise<void>>(MAX_QUEUED_COMMANDS);
    this.commands = new Map(commands.map((cmd) => [cmd.name, cmd]));
  }

  override async connect(): Promise<void> {
    await this.runConnect('CLI_CONNECT_ERROR', () => {
      this.rl = createInterface({
        input: process.stdin,
        output: process.stdout,
        prompt: 'senars> ',
        terminal: process.stdin.isTTY,
        completer: (line: string): [string[], string] => {
          const parts = splitWords(line);
          const lastPart = line.endsWith(' ') ? '' : (parts.at(-1) ?? '');
          const dotCmds = Array.from(this.commands.keys()).map((c) => `.${c}`);
          const dotMatches = dotCmds.filter((cmd) => cmd.startsWith(lastPart));
          const all = dotMatches.length ? dotMatches : [lastPart];
          return [all, lastPart];
        },
      });

      // Piped-at-once input (scripts/spawned tests) can deliver lines
      // before this handler attaches: readline buffers them and replays
      // on attach, but input arriving with EOF in the same tick can be
      // lost at 'close'. Count what this handler actually sees; the
      // close handler reports the gap loudly instead of dropping input
      // silently (U4b iii).
      let sawLine = false;
      // One serial queue for chat and commands alike: a blind-piped
      // `question\n/exit\n` must answer the question before /exit quits
      // (R1 first-run defect — chat used to race the command queue).
      const enqueue = (run: () => Promise<void>) => {
        this.cmdQueue.push(async () => {
          try {
            await run();
          } finally {
            this.processQueue();
          }
        });
        if (!this.cmdRunning) this.processQueue();
      };
      this.rl.on('line', async (line) => {
        sawLine = true;
        const trimmed = line.trim();
        if (!trimmed) {
          this.rl?.prompt();
          return;
        }


        // Dot commands (`.help`) and slash commands (`/exit`, `/quit`) are
        // commands; everything else is chat. Both go through the one serial
        // queue above. (`/exit` previously fell through to chat and never
        // quit — U4b i.)
        if (trimmed.startsWith('.') || trimmed.startsWith('/')) {
          const rest = trimmed.slice(1);
          enqueue(() => this.tryCommand(rest));
          return;
        }

        enqueue(() => this.handleMessage(this.createMessage('local-user', trimmed)));
      });

      this.rl.on('close', () => {
        // Drain queued commands before reporting disconnect: piped input
        // (EOF right behind the last line) must not drop still-queued
        // commands when an async handler outlives the final newline.
        // Input that never reached 'line' (pre-attach EOF) is reported,
        // not silently dropped (U4b iii).
        if (!sawLine && !process.stdin.isTTY) {
          this.logger.warn(
            'CLI closed with no input lines received — piped input written before the REPL attached may have been lost; the bot is interactive-first (type after the banner)'
          );
        }
        void this.waitForQueueIdle().then(() => this.setState('disconnected'));
      });

      // Named so it can be taken back off the process: an anonymous handler here
      // survived every disconnect and accumulated one per connect.
      const onSigint = (): void => {
        this.rl?.close();
      };
      process.on('SIGINT', onSigint);
      this.disposal.add(() => {
        process.off('SIGINT', onSigint);
      });
    });
    this.logger.info(`CLI connection ${this.id} connected (${this.commands.size} commands)`);
  }

  override async disconnect(reason?: string): Promise<void> {
    await this.runDisconnect(async () => {
      this.rl?.close();
      this.rl = null;
      await this.disposal.disposeAll();
      this.disposal = new DisposalRegistry();
    });
    this.logger.info(`CLI connection ${this.id} disconnected: ${reason ?? 'normal'}`);
  }

  async send(target: string, text: string): Promise<void> {
    if (target === this.id || target === 'local-user') {
      this.sendFn(text);
    }
  }

  protected override handleMessage = async (message: IOMessage): Promise<void> => {
    const handlers = this.messageHandlers.receivers();
    this.accountHandlerResults(await Promise.allSettled(handlers.map((h) => h(message))));
  };

  private async tryCommand(rest: string): Promise<void> {
    const parts = splitWords(rest);
    const cmdName = parts[0] ?? '';
    if (!cmdName) return;
    const args = parts.slice(1).join(' ');
    const cmd = this.commands.get(cmdName);
    if (!cmd) {
      this.sendFn(`Unknown command: ${cmdName}`);
      return;
    }

    try {
      const result = await cmd.execute(args);
      if (isQuitResult(result)) {
        this.sendFn('Goodbye!');
        await this.disconnect('quit');
        return;
      }
      if (result) this.sendFn(result);
    } catch (err) {
      this.sendFn(`Error: ${errMsg(err)}`);
    }
  }

  private waitForQueueIdle(): Promise<void> {
    if (!this.cmdRunning && this.cmdQueue.size() === 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      this.queueIdleResolvers.push(resolve);
    });
  }

  private processQueue(): void {
    if (this.cmdQueue.size() === 0) {
      this.cmdRunning = false;
      this.rl?.prompt();
      for (const resolve of this.queueIdleResolvers.splice(0)) resolve();
      return;
    }
    this.cmdRunning = true;
    const next = this.cmdQueue.shift()!;
    next().catch(() => {
      // Error already handled in tryCommand
    });
  }
}
