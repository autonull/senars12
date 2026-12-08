import { describe, expect, it } from 'vitest';
import { createRuntimeInstance } from '../../../src/facade/runtime-instance';
import { CommandRegistry } from '../../../src/commands/registry';
import { ConnectionManager } from '../../../src/io/connection-manager';
import { AuthManager } from '../../../src/io/auth';
import { registerRemoteCommands } from '../../../src/io/commands/remote';
import { connectionCommands } from '../../../src/io/commands/connection';
import { createAuthCommands } from '../../../src/io/commands/auth';

/**
 * Instance-owned command surface + bot transports (TODO15 §1.5/S3.2, C36):
 * the RuntimeInstance owns the command registry and connection manager; the
 * bot registers its remote commands into the instance registry. Exit check:
 * the instance command list equals the pre-rehome `createRemoteRegistry` list.
 */
const commandNames = (registry: CommandRegistry): string[] =>
  [...new Set(registry.getAll().map((c) => c.name))].sort();

describe('instance command surface + transports', () => {
  it('each instance owns distinct commands and connections', () => {
    const a = createRuntimeInstance();
    const b = createRuntimeInstance();
    expect(a.commands).toBeInstanceOf(CommandRegistry);
    expect(a.connections).toBeInstanceOf(ConnectionManager);
    expect(a.commands).not.toBe(b.commands);
    expect(a.connections).not.toBe(b.connections);
    expect(a.instanceId).toBeTruthy();
    expect(a.instanceId).not.toBe(b.instanceId);
  });

  it('seeded instances mint deterministic instanceIds (replay)', () => {
    const a = createRuntimeInstance({ seed: 42 });
    const b = createRuntimeInstance({ seed: 42 });
    expect(a.instanceId).toBe(b.instanceId);
    expect(createRuntimeInstance({ instanceId: 'fixed-id' }).instanceId).toBe('fixed-id');
  });

  it('instance command list equals the full remote command set (no drops)', async () => {
    const instance = createRuntimeInstance();
    const auth = new AuthManager();
    registerRemoteCommands(instance.commands, auth);

    const expected = [
      ...new Set(
        [...connectionCommands, ...createAuthCommands(new AuthManager())].map((c) => c.name)
      ),
    ].sort();
    expect(commandNames(instance.commands)).toEqual(expected);
    expect(commandNames(instance.commands)).toContain('/connect');
  });
});
