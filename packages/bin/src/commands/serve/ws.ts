/**
 * `senars serve ws` — WebSocket server.
 *
 * Mounts the io `ConnectionManager` (instance-owned, C36) with the
 * websocket factory and binds the shared agent to it (TODO16 §1.4/P8):
 * the advertised surface is the real io transport, not a stub. The io
 * WS transport accepts upgrades on any path; `--path` is accepted for
 * help compatibility and logged when it would filter.
 */
import { parseFlags } from '@senars/util/cli';
import { createLogger } from '@senars/util/logger';
import { setupGracefulShutdown } from '@senars/util/shutdown';
import type { CommandModule } from '../../lib/cli';
import type { CommonFlags, HelpSection } from '../../lib/cli-utils';
import { runCLI, standardSections } from '../../lib/cli-utils';
import { runEntrypoint } from '../../lib/fatal-error';

// Heavy graphs (io, lifecycle/agent, bot wiring) load inside main() only,
// so `senars serve ws --help` pays no transport/agent cost (TODO17 S3).

const logger = createLogger({ scope: 'serve:ws' });

export const sections: HelpSection[] = [
  standardSections.usage('senars serve ws', 'Start the WebSocket server (io ConnectionManager + agent)'),
  {
    title: 'Options',
    lines: [
      '--port <number>       WebSocket port (default: 8768)',
      '--host <address>      Bind address (default: 0.0.0.0)',
      '-p, --profile <kind>  Profile: logic | coprocessor | agent | device',
      '--web-ui              Enable Web UI',
    ],
  },
  standardSections.examples([
    'senars serve ws --port 8768',
    'senars serve ws --port 3000 --profile agent',
  ]),
];

export async function main(_flags: CommonFlags): Promise<void> {
  const { AuthManager, ConnectionManager } = await import('@senars/io');
  const { createAgentFromEnv } = await import('../../lib/lifecycle');
  const { createBindTo, createConnectionFactories, registerConnectionFactories } =
    await import('../../bot/connections');
  const { createRemoteRegistry } = await import('../../bot/wiring');
  const argv = parseFlags();
  const port = argv.num('--port', 8768);
  const host = argv.str('--host');

  const { agent, sessionManager, episodicMemory } = await createAgentFromEnv();
  await sessionManager.restore();

  const cm = new ConnectionManager();
  registerConnectionFactories(cm, createConnectionFactories(logger));

  const auth = new AuthManager();
  const registry = await createRemoteRegistry(auth);
  const bindTo = createBindTo(agent, auth, registry, sessionManager, episodicMemory, cm);

  const conn = await cm.addConnection(
    {
      id: 'serve-ws',
      enabled: true,
      type: 'websocket',
      config: { name: 'SeNARS WS', host: host ?? '0.0.0.0', port },
    },
    { emit: () => undefined, logger } as never
  );
  bindTo(conn);
  logger.info(`SeNARS WebSocket server listening on ws://${host ?? '0.0.0.0'}:${port}`);

  setupGracefulShutdown(async () => {
    await cm.shutdownAll();
  }, logger);
}

export const serveWsModule: CommandModule = { main, sections };

// Allow direct execution for testing
if (import.meta.url === `file://${process.argv[1]}`) {
  runEntrypoint(() => runCLI(main, { sections, version: '0.0.0' }));
}
