/**
 * Bot wiring — extracts the monolithic setup from bot/index.ts into focused, testable pieces.
 */

import type { ChatTier } from '@senars/cli';
import { buildCommands } from '@senars/cli';
import type { AttachedGame } from '@senars/cli/conversation-game';
import type { AppConfig, BotProfile, ParameterLedger } from '@senars/config';
import { DEFAULT_LEDGER_PATH } from '@senars/config/parameter-ledger';
import type { DialogueCapture, RetrospectiveAdapter } from '@senars/dialogue';
import type { AuthManager, CommandRegistry, Connection, ConnectionManager } from '@senars/io';
import { bindAgentToConnection, CLIConnection } from '@senars/io';
import { cachePath } from '@senars/config';
import { SourceReputation } from '@senars/kernel';
import type { resolveLMSettings } from '@senars/lm';
import {
  createReasoningRoute,
  handleMetricsRequest,
  type ReasoningHttpEngine,
} from '@senars/metrics';
import type { MemoryQuery } from '@senars/query';
import { createLogger, type Logger } from '@senars/util/logger';
import { setupGracefulShutdown } from '@senars/util/shutdown';
import type {
  BotRuntime,
  ConnectSpec,
  GroundednessState,
  ProvisionalState,
  RoutingState,
  TraceState,
} from '../commands/context';
import { registerRemoteCommands } from '@senars/io/commands/remote';
import { runSessionRetrospective } from '../commands/dialogue/retrospective';
import { buildBotCommands } from '../commands/index';
import { gpuSummary } from '../commands/lm';
import { readAppEnvConfig } from '../lib/env-config';
import type { AgentFromEnvResult } from '../lib/lifecycle';
import { collectChat } from './chat';
import { autoConnect } from './connections';
import {
  attachConversationGame,
  buildDialogueCapture,
  buildEnrich,
  buildGroundednessState,
  buildTraceState,
} from './runtime';

/** HTTP routes served ahead of auth. */
let httpKernel: ReasoningHttpEngine | undefined;
const reasoningRoute = createReasoningRoute(() => httpKernel);

export const serveHttpRoutes = async (
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse
): Promise<boolean> => (await handleMetricsRequest(req, res)) || reasoningRoute(req, res);

/** Register the remote connection + auth commands into an instance-owned registry (C36). */
export { registerRemoteCommands };

/** Build a fresh command registry for remote connections. */
export async function createRemoteRegistry(auth: AuthManager): Promise<CommandRegistry> {
  const { CommandRegistry } = await import('@senars/io');
  const registry = new CommandRegistry();
  await registerRemoteCommands(registry, auth);
  return registry;
}

/** Build the groundedness, trace, and dialogue capture state. */
export async function buildRuntimeState(wired: AgentFromEnvResult): Promise<{
  ground: GroundednessState;
  trace: TraceState;
  enrich: ((input: { utterance: string; at?: number }) => Promise<unknown>) | undefined;
  dialogue: DialogueCapture;
  conversationGame: AttachedGame | null;
  memoryQuery: MemoryQuery;
  strategyAdapter: RetrospectiveAdapter | undefined;
  parameterLedger: ParameterLedger;
  sourceReputation: SourceReputation;
}> {
  const { nar, episodicMemory, appConfig, lmService } = wired;

  // Groundedness gate
  const ground = buildGroundednessState(wired);

  // Trace state
  const trace = buildTraceState(wired);

  // Source reputation
  const DEFAULT_REPUTATION_PATH = cachePath('parameters', 'source-reputation');
  const sourceReputation = new SourceReputation({ path: DEFAULT_REPUTATION_PATH });
  nar.setSourceReputation(sourceReputation);

  // Conversation game attaches after this state is built; enrich built
  // here against null is rebuilt by attachGameAndRebuild once attached.
  const conversationGame: AttachedGame | null = null;
  const enrich = buildEnrich(wired, conversationGame, trace);

  // Dialogue capture
  const dialogue = buildDialogueCapture(wired, enrich, conversationGame);

  // Memory query
  const embeddingCache = nar.getSystemOneEmbeddingCache?.();
  const { MemoryQuery } = await import('@senars/query');
  const memoryQuery = new MemoryQuery({
    memory: nar.memory,
    episodic: episodicMemory,
    embed: embeddingCache
      ? async (text) => {
          const pointer = await embeddingCache.write(text).catch(() => undefined);
          return pointer ? embeddingCache.read(pointer) : undefined;
        }
      : undefined,
  });

  // Parameter ledger and strategy adapter
  const { ParameterLedger } = await import('@senars/config/parameter-ledger');
  const parameterLedger = new ParameterLedger({ path: DEFAULT_LEDGER_PATH });
  nar.setParameterLedger(parameterLedger);
  const narController = nar.getController?.();
  const { RetrospectiveAdapter } = await import('@senars/dialogue');
  const strategyAdapter = narController
    ? new RetrospectiveAdapter(narController as never, { ledger: parameterLedger })
    : undefined;

  return {
    ground,
    trace,
    enrich,
    dialogue,
    conversationGame,
    memoryQuery,
    strategyAdapter,
    parameterLedger,
    sourceReputation,
  };
}

/** Attach conversation game and rebuild enrich/dialogue with it. */
export async function attachGameAndRebuild(
  wired: AgentFromEnvResult,
  runtimeState: ReturnType<typeof buildRuntimeState>
): Promise<{
  conversationGame: AttachedGame | null;
  enrich: ReturnType<typeof buildEnrich>;
  dialogue: DialogueCapture;
}> {
  const conversationGame = await attachConversationGame(wired.nar, wired);
  const enrich = buildEnrich(wired, conversationGame, runtimeState.trace);
  const dialogue = buildDialogueCapture(wired, enrich, conversationGame);
  return { conversationGame, enrich, dialogue };
}

/** Create the BotRuntime object with all wired dependencies. */
export function createBotRuntime(
  wired: AgentFromEnvResult,
  deps: {
    cm: ConnectionManager;
    auth: AuthManager;
    registry: CommandRegistry;
    dialogue: DialogueCapture;
    memoryQuery: MemoryQuery;
    strategyAdapter: RetrospectiveAdapter | undefined;
    parameterLedger: ParameterLedger;
    conversationGame: AttachedGame | null;
    ground: GroundednessState;
    trace: TraceState;
    profile: BotProfile;
    tier: ChatTier;
    secretIds: Set<string>;
    appConfig: AppConfig;
  }
): BotRuntime {
  const routing: RoutingState = { auto: false, policy: 'balanced' };
  const provisional: ProvisionalState = { enabled: true };

  return {
    wired,
    cm: deps.cm,
    auth: deps.auth,
    registry: deps.registry,
    dialogue: deps.dialogue,
    memoryQuery: deps.memoryQuery,
    strategyAdapter: deps.strategyAdapter,
    parameterLedger: deps.parameterLedger,
    conversationGame: deps.conversationGame,
    ground: deps.ground,
    trace: deps.trace,
    routing,
    provisional,
    profile: deps.profile,
    tier: deps.tier,
    secretIds: deps.secretIds,
    appConfig: deps.appConfig,
    webuiHandle: null,
    attach: async (spec: ConnectSpec) => {
      const conn = await deps.cm.addConnection(
        { ...spec, enabled: true },
        { emit: () => undefined, logger: createLogger({ scope: 'bot-attach' }) }
      );
      bindAgentToConnection(
        deps.wired.agent as never,
        conn as never,
        {
          auth: deps.auth,
          commandRegistry: deps.registry,
          sessionManager: deps.wired.sessionManager,
          episodicMemory: deps.wired.episodicMemory,
          manager: deps.cm,
        } as never
      );
      return `Connected ${spec.type} as ${spec.id}`;
    },
  };
}

/** Set up CLI connection with commands. */
export function setupCLIConnection(
  rt: BotRuntime,
  sessionManager: AgentFromEnvResult['sessionManager']
): CLIConnection {
  let currentSession = sessionManager.getOrCreate('default');

  const core = buildCommands(
    rt.wired.nar,
    rt.wired.agent,
    rt.wired.lmService,
    sessionManager,
    () => currentSession,
    (s) => {
      currentSession = s;
    },
    {
      get: () => rt.tier,
      set: (t) => {
        rt.tier = t;
      },
    }
  );

  const commands = [...core.filter((c) => c.name !== 'help'), ...buildBotCommands(rt)];

  const cli = new CLIConnection(
    { id: 'cli-main', type: 'cli', enabled: true, config: { name: 'CLI', commands } } as never,
    { emit: () => undefined } as never
  );

  cli.onMessage(async (message) => {
    await collectChat(rt, message.text, rt.tier);
  });

  cli.onStateChange((state) => {
    if (state === 'disconnected') {
      // Bounded shutdown (U4b i): every step is raced against a timeout
      // and the process always exits — lingering timers/connections in
      // one subsystem must not strand the user at a dead prompt needing
      // Ctrl-D. The losing step's promise is still observed (no unhandled
      // rejection) but never waited on.
      const step = async (label: string, run: () => Promise<unknown>): Promise<void> => {
        let timer: NodeJS.Timeout | undefined;
        try {
          await Promise.race([
            run(),
            new Promise<never>((_, rejectStep) => {
              timer = setTimeout(
                () => rejectStep(new Error(`${label} timed out after 5s`)),
                5000
              );
            }),
          ]);
        } catch (error) {
          logger.warn(`Bot shutdown step '${label}' failed: ${(error as Error).message}`);
        } finally {
          if (timer) clearTimeout(timer);
        }
      };
      void (async () => {
        await step('session snapshot', () => sessionManager.snapshot());
        await step('session close', () => sessionManager.close());
        await step('agent stop', () => rt.wired.agent.stop());
        await step('connections shutdown', () => rt.cm.shutdownAll());
        process.exit(0);
      })();
    }
  });

  return cli;
}

/** Start auto-connections from environment. */
export async function startAutoConnections(
  cm: ConnectionManager,
  bindTo: (conn: Connection) => void,
  appConfig: AppConfig,
  logger: Logger
): Promise<void> {
  await autoConnect(cm, bindTo, appConfig, logger);
}

/** Start agent and optional Web UI. */
export async function startAgentAndUI(
  agent: AgentFromEnvResult['agent'],
  appConfig: AppConfig,
  logger: Logger
): Promise<void> {
  await agent.start();
  const appEnvConfig = readAppEnvConfig();
  if (appEnvConfig.enableWebUI) {
    const { startAgentUI } = await import('@senars/ui/server');
    startAgentUI(agent as never).catch((err: unknown) =>
      logger.error('Web UI failed to start', err as Error)
    );
  }
}

/** Set up graceful shutdown with auto-retrospect. */
export function setupShutdown(
  rt: BotRuntime,
  currentSession: { id?: string },
  logger: Logger
): void {
  setupGracefulShutdown(async () => {
    logger.info('Shutting down...');
    if (rt.appConfig.dialogue?.autoRetrospect) {
      await runSessionRetrospective(rt, currentSession.id ?? 'default').catch((e) =>
        logger.warn('Auto-retrospect failed', { error: (e as Error).message })
      );
    }
    await rt.wired.sessionManager.snapshot();
    await rt.wired.sessionManager.close();
    await rt.wired.agent.stop();
    await rt.cm.shutdownAll();
    logger.info('Bot stopped');
  }, logger);
}

/** Print startup banner. */
export async function printBanner(
  rt: BotRuntime,
  lmConfig: ReturnType<typeof resolveLMSettings>
): Promise<void> {
  console.log(`\n${rt.profile.name} — CLI-first bot. Type .help for commands, or just chat!`);
  console.log(
    `LM: ${lmConfig.provider} ${lmConfig.model ?? 'local-model'}${
      lmConfig.provider === 'llamacpp-embedded'
        ? ` (gpu=${lmConfig.llamacppGpu ?? 'auto'}:${await gpuSummary()})`
        : ''
    }`
  );
  const { createConnectionConfigsFromEnv: createConfigs } = await import('@senars/io');
  const autoConns = createConfigs({ irc: rt.appConfig.connections?.irc });
  createLogger({ scope: 'bot' }).info(`Bot ready: ${autoConns.length} auto-connection(s)`);
}
