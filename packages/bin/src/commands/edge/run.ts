/**
 * `senars edge run` — Edge Worker (Zero-LM, WASM-only deployment)
 *
 * A minimal worker that runs the device profile with
 * WASM-compatible oracles only. No containers, no external binaries,
 * no Python. Single-file bundle with vendored .wasm modules.
 */

import { createLogger } from '@senars/util/logger';
import { type CommonFlags, profileHelpSection, runCommandModule } from '../../lib/cli-utils';
import { getProfile } from '@senars/profiles/index';
import { createCommandModule, flagHelpers, handleErrors } from '../../lib/command-base';
import { createAgentFromEnv, runAgent } from '../../lib/lifecycle';
import { startEdgeWebUI } from '../../lib/edge-web-ui';

const logger = createLogger({ scope: 'edge:run' });

/** Edge worker configuration. */
export interface EdgeWorkerConfig {
  /** Profile to use (default: 'device'). */
  profile?: 'device' | 'logic' | 'coprocessor';
  /** Whether to enable Web UI (default: false). */
  enableWebUI?: boolean;
  /** Port for Web UI if enabled (default: 8765). */
  webUIPort?: number;
}

/**
 * Keep-alive until SIGINT/SIGTERM, then run `shutdown` and resolve.
 * The signal wiring of `runEdgeWorker`, extracted for hermetic tests.
 */
export const waitForStopSignal = async (shutdown: () => Promise<void>): Promise<void> => {
  await new Promise<void>((resolve) => {
    let settling = false;
    const onSignal = async (): Promise<void> => {
      // Settle exactly once: a rejecting shutdown logs and still resolves
      // (the old bare handler floated the rejection and hung past the
      // signal forever), listeners come off, and a second signal during
      // the close cannot re-enter it (S84 audit).
      if (settling) return;
      settling = true;
      try {
        await shutdown();
      } catch (error) {
        logger.error(
          'edge worker shutdown failed',
          error instanceof Error ? error : undefined
        );
      } finally {
        process.off('SIGINT', onSignal);
        process.off('SIGTERM', onSignal);
        resolve();
      }
    };
    process.on('SIGINT', onSignal);
    process.on('SIGTERM', onSignal);
  });
};

/**
 * Create and run the edge worker.
 */
export async function runEdgeWorker(config: EdgeWorkerConfig = {}): Promise<void> {
  const profileKind = config.profile ?? 'device';
  const profile = getProfile(profileKind);

  if (!profile) {
    console.error(`Unknown profile: ${profileKind}`);
    process.exit(1);
  }

  if (profile.requiresLM) {
    console.warn(`Warning: Profile '${profileKind}' requires LM but edge worker runs without LM.`);
  }

  console.log(`Starting SeNARS Edge Worker with profile: ${profile.name} (${profile.id})`);
  console.log(`Faculties: ${profile.faculties.join(', ')}`);
  console.log(`Oracles: ${profile.oracles.join(', ')}`);
  console.log(`Packs: ${profile.artifacts.join(', ')}`);

  // Create agent with device profile settings
  const { agent } = await createAgentFromEnv({
    narConfig: {
      maxConcepts: 100,
      fuelBudget: 1000,
      maxDepth: 10,
      enableTemporal: false,
    },
  });

  await runAgent(agent);

  let shutdownWebUI: (() => Promise<void>) | null = null;
  if (config.enableWebUI) {
    shutdownWebUI = await startEdgeWebUI({
      port: config.webUIPort ?? 8765,
      agent,
      profile: profile.id,
      faculties: profile.faculties,
      oracles: profile.oracles,
    });
  } else {
    console.log('SeNARS Edge Worker running (no UI).');
  }

  // Keep process alive until a stop signal, then shut the web UI down.
  await waitForStopSignal(async () => {
    await shutdownWebUI?.();
  });
}

export const sections = createCommandModule(
  {
    name: 'edge run',
    description: 'Run edge worker (zero-LM, WASM-only)',
    usage: 'senars edge run [options]',
    sections: [
      profileHelpSection(
        ['device', 'logic', 'coprocessor'].map((p) => {
          const profile = getProfile(p)!;
          return { id: profile.id, name: profile.name, description: profile.description };
        })
      ),
      {
        lines: [
          '-p, --profile <kind>     Select profile: device | logic | coprocessor (default: device)',
          '--web-ui                 Enable Web UI',
          '--port <number>          Web UI port (default: 8765)',
          '-v, --version            Show version',
          '--verbose                Verbose output',
          '--quiet                  Suppress non-error output',
        ],
      },
    ],
    examples: [
      'senars edge run',
      'senars edge run --profile logic --web-ui --port 3000',
      'npx senars edge run --profile coprocessor',
    ],
  },
  async (flags: CommonFlags, positional: string[], rawFlags): Promise<void> => {
    await handleErrors(
      async () => {
        const config: EdgeWorkerConfig = {
          profile:
            (flagHelpers.str(
              rawFlags,
              '--profile',
              flags.profile as string
            ) as EdgeWorkerConfig['profile']) ?? 'device',
          enableWebUI: flags.webUI,
          webUIPort: flags.webUIPort,
        };

        await runEdgeWorker(config);
      },
      flags,
      'edge run'
    );
  }
);

export const edgeRunModule: CommandModule = { main: sections.main, sections: sections.sections };

// Allow direct execution for testing
runCommandModule(import.meta.url, sections);
