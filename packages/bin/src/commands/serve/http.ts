/**
 * `senars serve http` — HTTP/UI server.
 *
 * Mounts the UI server (`startAgentUI`, the same server the e2e suites
 * prove) behind the serve command (TODO16 §1.4/P8): the advertised
 * surface is the real TransportPort adapter, not a stub. One shared
 * agent instance serves HTTP routes and the `/ws` + `/cognitive-stream`
 * upgrades the UI server owns.
 */
import { parseFlags } from '@senars/util/cli';
import { createLogger } from '@senars/util/logger';
import { setupGracefulShutdown } from '@senars/util/shutdown';
import type { CommandModule } from '../../lib/cli';
import type { CommonFlags, HelpSection } from '../../lib/cli-utils';
import { runCLI, standardSections } from '../../lib/cli-utils';
import { runEntrypoint } from '../../lib/fatal-error';

// Heavy graphs (LM root, lifecycle/agent) load inside main() only, so
// `senars serve http --help` pays no agent-graph cost (TODO17 S3 pattern).


const logger = createLogger({ scope: 'serve:http' });

export const sections: HelpSection[] = [
  standardSections.usage('senars serve http', 'Start the HTTP/UI server (agent + UI + WS upgrades)'),
  {
    title: 'Options',
    lines: [
      '--port <number>       HTTP port (default: 8767)',
      '--host <address>      Bind address (default: localhost, or 0.0.0.0 in CI)',
      '-p, --profile <kind>  Profile: logic | coprocessor | agent | device',
      '--web-ui              Enable Web UI (this command always serves the UI)',
    ],
  },
  standardSections.examples([
    'senars serve http --port 8767',
    'senars serve http --port 3000 --profile agent',
  ]),
];

export async function main(_flags: CommonFlags): Promise<void> {
  const { resolveLMSettings } = await import('@senars/lm');
  const { probeLMAvailability } = await import('../../lib/diagnostics');
  const { createAgentFromEnv } = await import('../../lib/lifecycle');
  const argv = parseFlags();
  const port = argv.num('--port', 8767);
  const host = argv.str('--host');

  // Honest serving (U7): an agent profile without a reachable LM still
  // serves HTTP/UI, but chat/generation legs will fail — warn U2-style
  // up front instead of half-serving silently.
  const profile = argv.str('--profile', '');
  if (profile === 'agent' && !(await probeLMAvailability(resolveLMSettings()))) {
    console.warn(
      'Warning: profile "agent" requires LM but none is available. Set LM_API_KEY or LM_ENDPOINT, set LM_LLAMACPP_MODEL, or run `senars setup` to fetch a local model (.models/*.gguf is auto-discovered). The HTTP/UI server will start; generation-dependent features will fail until a model is reachable.'
    );
  }

  const { agent, sessionManager, appConfig, instance } = await createAgentFromEnv();
  await sessionManager.restore();

  const { startAgentUI } = await import('@senars/ui/server');
  const workspaceRoot = appConfig.adaptive.workspaceRoot;
  const server = await startAgentUI(agent as never, {
    port,
    ...(host ? { host } : {}),
    ...(workspaceRoot ? { workspaceRoot } : {}),
    connections: instance.connections,
  });
  const actualPort = server.address().port;
  logger.info(
    `SeNARS HTTP/UI server at http://${host ?? 'localhost'}:${actualPort} (requested :${port})`
  );

  setupGracefulShutdown(async () => {
    await server.close();
  }, logger);
}

export const serveHttpModule: CommandModule = { main, sections };

// Allow direct execution for testing
if (import.meta.url === `file://${process.argv[1]}`) {
  runEntrypoint(() => runCLI(main, { sections, version: '0.0.0' }));
}
