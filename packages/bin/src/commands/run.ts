/**
 * `senars run` — Run agent with profile (default command).
 */

import { createLogger } from '@senars/util/logger';
import type { CommandModule } from '../lib/cli';
import type { CommonFlags, HelpSection } from '../lib/cli-utils';
import { runCLI, standardSections } from '../lib/cli-utils';
import { runEntrypoint } from '../lib/fatal-error';

// Heavy graphs (autonomy, LM root, profiles, lifecycle/agent) load inside
// main() only, so `senars run --help` pays no agent-graph cost (TODO17 S3).

export const sections: HelpSection[] = [
  standardSections.usage('senars run', 'Run agent with profile (default)'),
  {
    title: 'Options',
    lines: [
      '-p, --profile <kind>    Profile: logic | coprocessor | agent | device | auditor (default: agent)',
      '--config <path>         Config file (default: senars.config.json or SENARS_CONFIG)',
      '--web-ui                Enable Web UI',
      '--port <number>         Web UI port (default: 8765)',
      '--auto                  Enable autonomous mode (continuous NAR cycles with safety boundary)',
      '--auto-mode <mode>      Autonomy mode: manual | stepping | continuous (default: continuous)',
      '--auto-hz <number>      Ticks per second in continuous mode (default: 1)',
      '--auto-max-cycles <n>   Max cycles per window (default: 100)',
      '--safe-mode             Disable LM/autonomy for safe hermetic runs',
    ],
  },
  standardSections.examples([
    'senars run',
    'senars run --profile agent',
    'senars run --profile logic --web-ui',
    'senars run --auto',
    'senars run --auto --auto-mode stepping',
    'senars run --safe-mode',
  ]),
];

export async function main(flags: CommonFlags): Promise<void> {
  const { AUTONOMY_MODES } = await import('@senars/autonomy');
  const { resolveLMSettings } = await import('@senars/lm/index');
  const { getProfile } = await import('@senars/profiles/index');
  const { probeLMAvailability } = await import('../lib/diagnostics');
  const { maybeStartWebUI } = await import('../lib/entrypoint-base');
  const { readAppEnvConfig } = await import('../lib/env-config');
  const { createAgentFromEnv, runAgent } = await import('../lib/lifecycle');
  const profile = getProfile(flags.profile ?? 'agent');

  if (!profile) {
    console.error(`Unknown profile: ${flags.profile}`);
    process.exit(1);
  }

  const autoEnabled = flags.auto === true;
  const safeMode = flags.safeMode === true;
  const autoMode = (flags.autoMode as string) ?? (autoEnabled ? 'continuous' : 'manual');
  const autoHz = flags.autoHz ? parseInt(String(flags.autoHz), 10) : 1;
  const autoMaxCycles = flags.autoMaxCycles ? parseInt(String(flags.autoMaxCycles), 10) : 100;

  if (!AUTONOMY_MODES.includes(autoMode as any)) {
    console.error(`Invalid auto-mode: ${autoMode}. Must be one of: ${AUTONOMY_MODES.join(', ')}`);
    process.exit(1);
  }

  console.log(`Starting SeNARS with profile: ${profile.name} (${profile.id})`);
  if (autoEnabled) {
    console.log(
      `  Autonomous mode: ENABLED (${autoMode} @ ${autoHz}Hz, max ${autoMaxCycles} cycles/window)`
    );
  }
  if (safeMode) {
    console.log(`  Safe mode: ENABLED (LM/autonomy disabled)`);
  }

  if (profile.requiresLM && !safeMode) {
    const envConfig = readAppEnvConfig();
    if (!envConfig.enableWebUI && !(await probeLMAvailability(resolveLMSettings()))) {
      console.warn(
        'Warning: Profile requires LM but none is available. Set LM_API_KEY or LM_ENDPOINT, set LM_LLAMACPP_MODEL, or run `senars setup` to fetch a local model (.models/*.gguf is auto-discovered).'
      );
    }
  }

  const narConfig: Record<string, unknown> = { maxConcepts: 100 };

  if (autoEnabled && !safeMode) {
    narConfig.autonomy = {
      enabled: true,
      mode: autoMode,
      hz: autoHz,
      maxCyclesPerWindow: autoMaxCycles,
      maxWallClockMsPerWindow: 60_000,
      backpressureThreshold: 0.8,
      policies: { heartbeat: true, curiosity: true, consolidation: true },
      curiosity: { maxQuestionsPerWindow: 3, maxConfidence: 0.4 },
      consolidation: { intervalCycles: 50 },
    };
  } else if (safeMode) {
    narConfig.autonomy = { enabled: false };
  }

  const { agent } = await createAgentFromEnv({ narConfig, configPath: flags.configPath });
  await runAgent(agent);
  await maybeStartWebUI(agent, flags.webUI, flags.webUIPort, createLogger({ scope: 'senars' }));
}

export const runModule: CommandModule = {
  main,
  sections,
};

if (import.meta.url === `file://${process.argv[1]}`) {
  runEntrypoint(() => runCLI(main, { sections }));
}
