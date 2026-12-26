/**
 * Shared bin lifecycle utilities — agent startup, shutdown, env-based creation.
 */

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cachePath, envStr } from '@senars/config';
import { EpisodicMemory } from '@senars/memory/episodic';
import { consolidateEpisodes, type PromotionResult } from '@senars/memory/retrieval-verified';
import { createLogger } from '@senars/util/logger';
import { setupGracefulShutdown } from '@senars/util/shutdown';
import type { ExtendedAgent, NARConfig } from '@senars/agent/index';
import { NARBuilder } from '@senars/agent/index';
import { type AppConfig, loadConfig } from '@senars/config/index';
import {
  configureLM,
  createConfiguredLMRules,
  createLMService,
  createSeNARSRegistry,
  resolveEmbeddingGenerator,
  setRouting,
} from '@senars/lm/index';
import { JsonlSessionManager } from '@senars/memory/index';
import { createRuntimeInstance, type RuntimeInstance } from '@senars/facade/runtime-instance';
import type { AttachedGame } from '@senars/cli/conversation-game';
import { senarsAblated } from './ablate';
import { attachConversationGame, installConversationTick } from './conversation-tick';
import { readEpisodicConfig, readDialogueConfig } from './env-config';
import { attachMettaEngine, mettaPort } from './metta';

export interface AgentFromEnvOptions {
  narConfig?: Partial<NARConfig>;
  /** Config file path from `--config`; takes precedence over `SENARS_CONFIG`/default file. */
  configPath?: string;
  /** Optional progress callback for transformers.js model downloads (0-1). */
  onModelDownloadProgress?: (progress: number) => void;
  /**
   * Composition-root instance (C52): when supplied, its gates/thread scope/
   * cycle trace flow into the build; absent ⇒ one is created and returned.
   */
  instance?: RuntimeInstance;
  /** Injected LM service (composition roots/tests). Absent ⇒ created from settings. */
  lmService?: ReturnType<typeof createLMService>;
}

export interface AgentFromEnvResult {
  agent: ExtendedAgent;
  nar: import('@senars/agent/index').NAR;
  sessionManager: JsonlSessionManager;
  episodicMemory: EpisodicMemory;
  lmService: ReturnType<typeof createLMService>;
  /** The composition-root instance owning this agent's registries/telemetry. */
  instance: RuntimeInstance;
  /** Conversation game attached at the root (reflex tick); null when System One is disabled. */
  conversationGame: AttachedGame | null;
  appConfig: import('@senars/config/index').AppConfig;
  profile: import('@senars/config/index').BotProfile;
  /** Retrieval-verified long-term memory consolidation pass. */
  consolidateMemory: (options?: {
    limit?: number;
    relevanceThreshold?: number;
    dedupeThreshold?: number;
  }) => Promise<PromotionResult>;
}

/** Maps config-file memory/inference blocks onto NARConfig core keys. */
const narCoreOverrides = (appConfig: AppConfig): Partial<NARConfig> => {
  const { memory, inference } = appConfig;
  const overrides: Partial<NARConfig> = {};
  const set = <K extends keyof NARConfig>(key: K, value: NARConfig[K] | undefined): void => {
    if (value !== undefined) (overrides as Record<string, unknown>)[key] = value;
  };

  set('maxConcepts', memory.maxConcepts ?? appConfig.capabilities.senars.maxConcepts);
  set('maxDerivationDepth', inference.maxDerivationDepth);
  set('maxDerivationsPerStep', inference.maxDerivationsPerStep);
  set('cpuThrottleMs', inference.cpuThrottleMs);
  set('cyclesPerStep', appConfig.backends.nar.cyclesPerStep);
  set('statePath', appConfig.backends.nar.statePath);
  if (appConfig.backends.nar.autonomy) overrides.autonomy = appConfig.backends.nar.autonomy;
  return overrides;
};

/** Schema defaults → file → env → CLI `narConfig` overrides. */
export const resolveNarOverrides = (
  appConfig: AppConfig,
  cliNarConfig?: Partial<NARConfig>
): Partial<NARConfig> => ({
  ...narCoreOverrides(appConfig),
  ...(appConfig.systemOne ? { systemOne: appConfig.systemOne } : {}),
  ...cliNarConfig,
});

export async function createAgentFromEnv(
  options?: AgentFromEnvOptions
): Promise<AgentFromEnvResult> {
  const appConfig = await loadConfig(options?.configPath);

  // `production` block: alternate LM settings activated via LM_PROFILE=production.
  if (appConfig.production && envStr('LM_PROFILE') === 'production') {
    configureLM({ ...appConfig.lm, ...appConfig.production });
  } else if (appConfig.lm) {
    configureLM(appConfig.lm);
  }
  const registry = createSeNARSRegistry();
  const lmService = options?.lmService ?? createLMService();
  if (options?.onModelDownloadProgress) {
    lmService.setProgressCallback(options.onModelDownloadProgress);
  }
  if (appConfig.routing) {
    setRouting({
      candidates: appConfig.routing.candidates,
      offlineOnly: appConfig.routing.offlineOnly,
      maxLatencyMs: appConfig.routing.maxLatencyMs,
      objectives: appConfig.routing.objectives,
      offlineLadder: appConfig.routing.offlineLadder,
    });
  }
  const ablate = senarsAblated();
  const episodicCfg = readEpisodicConfig();
  const dialogueCfg = readDialogueConfig();
  // Ablated memory writes nowhere and reads an empty fresh ledger — a
  // disabled memory over the shared path would still scan prior episodes.
  const episodicMemory = new EpisodicMemory({
    enabled: !ablate.has('memory'),
    basePath: ablate.has('memory')
      ? mkdtempSync(join(tmpdir(), 'senars-ablated-memory-'))
      : episodicCfg.memoryPath,
    retentionDays: episodicCfg.retentionDays,
  });
  if (ablate.size > 0) {
    createLogger({ scope: 'lifecycle' }).warn(
      `SENARS_ABLATE active — unwired subsystems: ${[...ablate].join(', ')}`
    );
  }

  const sessionManager = new JsonlSessionManager({ basePath: cachePath('sessions') });

  // Composition root (C52): the instance owns gates/thread-scope/cycle-trace
  // for this agent; explicit narConfig options still win over its defaults.
  const instance = options?.instance ?? createRuntimeInstance({ lmService });

  const builder = NARBuilder.fromProfile('tool-use')
    .withLM(lmService)
    .withNarConfig({
      providerRegistry: registry,
      gateRegistry: instance.gates,
      cycleTrace: instance.cycleTrace,
      ...resolveNarOverrides(appConfig, options?.narConfig),
    })
    .withMemory(episodicMemory)
    .withSessionManager(sessionManager)
    .withProfile({
      name: appConfig.profile.name,
      personality: appConfig.profile.personality,
      narrateTier: appConfig.profile.narrateTier,
    })
    .withConversation({
      maxHistory: appConfig.bot.conversation.maxHistory,
      summaryThreshold: appConfig.bot.conversation.summaryThreshold,
    })
    .withTrajectoryStorePath(appConfig.systemOne?.distillation?.trajectoryPath)
    .withSkills(appConfig.bot.skills)
    .withEngines({ nar: !ablate.has('engine') && appConfig.backends.nar.enabled })
    .withThreadScope(instance.threadScope)
    .withDialogueCapture(dialogueCfg);
  if (!ablate.has('metta')) builder.withMetta(mettaPort());
  const wired = await builder.build();
  const { nar, agent: coreAgent } = wired;
  if (!ablate.has('metta')) await attachMettaEngine(coreAgent);

  // Reflex tick at the shared root (TODO19 N13 residual): every entry that
  // chats through this agent steps the conversation game per turn, not only
  // the bot entry. Entries installing their own pipeline replace it wholesale.
  const conversationGame = await attachConversationGame(nar, episodicMemory);
  installConversationTick(coreAgent as { 
    setMacroPipeline(phases: unknown[]): void; 
    getMacroPipeline?(): readonly unknown[];
    episodicMemory?: EpisodicMemory;
  }, conversationGame);

  // LM rules from config (`bot.lmRules.rules`) — presets by id, unknown ids logged.
  if (appConfig.bot.lmRules.enabled && appConfig.bot.lmRules.rules.length > 0) {
    const logger = createLogger({ scope: 'lifecycle' });
    const { rules, unknownIds } = createConfiguredLMRules(lmService, appConfig.bot.lmRules.rules);
    for (const rule of rules) nar.getProcessor().registerModelRule(rule);
    for (const id of unknownIds) logger.warn(`Unknown LM rule id in config: ${id}`);
  }

  return {
    agent: coreAgent as unknown as ExtendedAgent,
    nar,
    sessionManager,
    episodicMemory,
    lmService,
    instance,
    conversationGame,
    appConfig,
    profile: appConfig.profile,
    consolidateMemory: async (options) => {
      const logger = createLogger({ scope: 'memory' });
      return await consolidateEpisodes(
        {
          episodic: episodicMemory,
          lm: lmService,
          embeddings: resolveEmbeddingGenerator(),
          promote: async (content, provenance) => {
            logger.info(`Memory promoted with provenance: ${JSON.stringify(provenance)}`);
            const safeContent = content.replace(/["\\]/g, ' ').trim();
            // D7: await — consolidation must report only beliefs that landed.
            await nar.believe(`(consolidated_memory --> "${safeContent}").`);
          },
        },
        options
      );
    },
  };
}

export interface RunAgentOptions {
  onShutdown?: () => Promise<void>;
}

export async function runAgent(agent: ExtendedAgent, options?: RunAgentOptions): Promise<void> {
  const logger = createLogger({ scope: 'lifecycle' });

  await agent.start();

  setupGracefulShutdown(async () => {
    await options?.onShutdown?.();
    await agent.stop();
  }, logger);
}
