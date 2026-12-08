/**
 * Remote command registration (TODO15 §1.5/S3.2, C36) — the bot's connection
 * + auth commands, registered into an instance-owned `CommandRegistry`.
 * Lives with the io command groups it registers; `bin/bot/wiring` re-exports
 * it for the bot composition root.
 */
import type { AuthManager } from '../auth';
import type { CommandRegistry } from './registry';
import { connectionCommands } from './connection';
import { createAuthCommands } from './auth';

/** Register the remote connection + auth commands into a registry. */
export function registerRemoteCommands(registry: CommandRegistry, auth: AuthManager): void {
  for (const command of [...connectionCommands, ...createAuthCommands(auth)]) {
    registry.register(command);
  }
}
