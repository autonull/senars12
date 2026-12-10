/**
 * IRC connection factory (TODO17 P6 proof refs) — the bot connection
 * factories construct real transport connections; construction must not
 * touch the network (connect happens on start), so this asserts the wired
 * factory shapes in-process.
 */
import { IRCConnection } from '@senars/io';
import { createLogger } from '@senars/util/logger';
import { createConnectionFactories } from '@senars/bin/bot/connections';
import { describe, expect, it } from 'vitest';

describe('bot connection factories (in-process)', () => {
  it('irc factory constructs an IRCConnection with defaults, unconnected', () => {
    const factories = createConnectionFactories(createLogger({ scope: 'test:irc-factory' }));
    const connection = factories.irc({ id: 'test-irc', config: {} } as never);
    expect(connection).toBeInstanceOf(IRCConnection);
    expect(connection.type).toBe('irc');
  });

  it('cli factory constructs a CLIConnection', () => {
    const factories = createConnectionFactories(createLogger({ scope: 'test:cli-factory' }));
    const connection = factories.cli({ id: 'test-cli', config: {} } as never);
    expect(connection.type).toBe('cli');
  });
});
