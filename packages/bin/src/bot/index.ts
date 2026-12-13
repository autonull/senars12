/**
 * SeNARS Bot — unified interactive entry point.
 *
 * CLI-only by default: no IRC/WS/HTTP/MCP unless ENABLE_*=true or started
 * at runtime via `.connect`. Replaces bot-ai.ts, repl.ts, status.ts,
 * doctor.ts, multi-agent.ts, tune.ts (`--status/--doctor/--tune/--arcade/
 * --multiagent` delegate to `src/bin/lib/*` runners).
 *
 * This module owns wiring, lifecycle and chat capture. The `.command` surface
 * lives in `src/bin/commands/*`; non-interactive runners in `src/bin/lib/*`.
 */

import { DEFAULT_MACRO_PIPELINE } from '@senars/agent/phases';
import { createCapturePhase } from '@senars/agent/pipeline';
import { AuthManager } from '@senars/io';
import { type Flags, parseFlags } from '@senars/util/cli';
import { ensureDir } from '@senars/util/fs';
import { createLogger } from '@senars/util/logger';
import { createConversationTickPhase } from '../lib/conversation-tick';
import { probeLMAvailability } from '../lib/diagnostics';
import { runDoctor } from '../lib/doctor-report';
import { readAuthConfig } from '../lib/env-config';
import { runEntrypointIfMain } from '../lib/fatal-error';
import { createAgentFromEnv } from '../lib/lifecycle';
import { isOneShot, readOneShot, runOneShot } from '../lib/oneshot';
import { runStatus } from '../lib/status-report';
import { runTune } from '../lib/tune-runner';
import {
  createBindTo,
  createConnectionFactories,
  registerConnectionFactories,
} from './connections';
import { runMultiAgentEntry } from './multi-agent';
import {
  attachGameAndRebuild,
  buildRuntimeState,
  createBotRuntime,
  printBanner,
  registerRemoteCommands,
  setupCLIConnection,
  setupShutdown,
  startAgentAndUI,
  startAutoConnections,
} from './wiring';

// runArcade is dynamically imported to avoid circular dependencies.
// The arcade runner lives in the repo (scripts/arcade.ts, `pnpm arcade`);
// outside a checkout it is unavailable — say so instead of a module error.
const runArcade = async (): Promise<unknown> => {
  try {
    return await import('../../../../scripts/arcade');
  } catch {
    throw new Error('arcade is not available in this install — run `pnpm arcade` from a repo checkout');
  }
};

const logger = createLogger({ scope: 'bot' });

/** Non-interactive modes that delegate to lib runners. */
const NON_INTERACTIVE_MODES: Record<string, () => Promise<unknown>> = {
  '--status': runStatus,
  '--doctor': runDoctor,
  '--tune': runTune,
  '--arcade': runArcade,
  '--multiagent': runMultiAgentEntry,
};

async function runNonInteractive(flags: Flags): Promise<boolean> {
  if (flags.has('--help', '-h')) {
    console.log(
      [
        'Usage: pnpm run bot [-- --status|--doctor|--tune|--arcade|--multiagent] [--json]',
        '       pnpm run bot -- "(a-->b). (a-->c)?" [--steps N] [--json]',
        '',
        'One-shot: positional Narsese (one argument may hold several sentences). The punctuation is the task type — "." belief, "!" goal, "?" question — and questions print their answer with its derivation.',
        'No arguments: interactive CLI (senars> ). Connections are opt-in via .connect or ENABLE_IRC/WS/HTTP/MCP=true.',
      ].join('\n')
    );
    return true;
  }

  const mode = Object.keys(NON_INTERACTIVE_MODES).find((flag) => flags.has(flag));
  if (mode) {
    await NON_INTERACTIVE_MODES[mode]?.();
    return true;
  }

  if (isOneShot(flags)) {
    await runOneShot(readOneShot(flags));
    return true;
  }

  return false;
}

async function main(): Promise<void> {
  if (await runNonInteractive(parseFlags())) return;

  // Fail fast with guidance instead of stalling silently while LM
  // probing runs during wiring (U4b ii): if the configured provider
  // cannot answer, say so before the long build, in the U2 wording.
  const { resolveLMSettings } = await import('@senars/lm');
  if (!(await probeLMAvailability(resolveLMSettings()))) {
    console.warn(
      'Warning: no LM is available for the configured provider. Set LM_API_KEY or LM_ENDPOINT, set LM_LLAMACPP_MODEL, or run `senars setup` to fetch a local model (.models/*.gguf is auto-discovered). Chat will still start; generation-dependent replies may fail until a model is reachable.'
    );
  }

  await ensureDir('.cache/sessions').catch(() => undefined);
  const wired = await createAgentFromEnv();
  const { agent, sessionManager, profile } = wired;
  const { resolveLMConfig } = await import('@senars/lm');
  const lmConfig = resolveLMConfig();
  const settings = resolveLMSettings();
  const { nar, lmService, episodicMemory } = wired;

  // Set httpKernel for reasoning route
  const httpKernel = nar as unknown as import('@senars/metrics').ReasoningHttpEngine;
  const { createReasoningRoute } = await import('@senars/metrics');
  createReasoningRoute(() => httpKernel);

  const auth = new AuthManager();
  const authCfg = readAuthConfig();
  if (authCfg.secret) for (const id of authCfg.connectionIds) auth.setSecret(id, authCfg.secret);

  const cm = wired.instance.connections;
  const factories = createConnectionFactories(logger);
  registerConnectionFactories(cm, factories);

  const currentSession = sessionManager.getOrCreate('default');
  const tier: import('@senars/cli').ChatTier = profile.narrateTier;

  // Build runtime state (groundedness, trace, enrich, dialogue, memory, strategy)
  const runtimeState = await buildRuntimeState(wired);

  // Attach conversation game and rebuild enrich/dialogue with it
  const { conversationGame, dialogue } = await attachGameAndRebuild(wired, runtimeState);

  // Per-turn reflex tick + dialogue capture after the default phases: the tick
  // steps the conversation game on the completed exchange (decisions inside the
  // turn), capture then records it with reflex attribution via the enrich join.
  agent.setMacroPipeline([
    ...DEFAULT_MACRO_PIPELINE,
    createConversationTickPhase(conversationGame),
    createCapturePhase(dialogue),
  ]);

  // Parameter ledger and strategy adapter (already in runtimeState)
  const { parameterLedger, strategyAdapter } = runtimeState;

  // System One is configured at build time (config `systemOne.enabled` +
  // restart, lifecycle.ts); mutating appConfig here cannot reconfigure the
  // built NAR, and empirically hangs agent.chat (TODO17 P3 funnel: bot REPL
  // chat produced no replies with this block, streams without it).

  // Instance-owned command surface (C36) and bind function
  const registry = wired.instance.commands;
  await registerRemoteCommands(registry, auth);
  const secretIds = new Set<string>();
  const bindTo = createBindTo(agent, auth, registry, sessionManager, episodicMemory, cm);

  // Create BotRuntime
  const rt = createBotRuntime(wired, {
    cm,
    auth,
    registry,
    dialogue,
    memoryQuery: runtimeState.memoryQuery,
    strategyAdapter,
    parameterLedger,
    conversationGame,
    ground: runtimeState.ground,
    trace: runtimeState.trace,
    profile: wired.appConfig.profile,
    tier,
    secretIds,
    appConfig: wired.appConfig,
  });

  // Set up CLI connection
  const cli = setupCLIConnection(rt, sessionManager);
  await cli.connect();
  agent.mount(cli as never);

  // Start auto-connections
  await startAutoConnections(cm, bindTo, wired.appConfig, logger);

  // Start agent and optional Web UI
  await startAgentAndUI(agent, wired.appConfig, logger);

  // Set up graceful shutdown
  setupShutdown(rt, currentSession, logger);

  // Print banner
  await printBanner(rt, settings);
}

export { main };

runEntrypointIfMain(main, import.meta.url);
