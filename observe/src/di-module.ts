import { Container, createModule } from '@senars/util/di';
import { Tokens } from '@senars/util/di';
import type { Logger } from '@senars/util/logger';
import { createLogger } from '@senars/util/logger';
import { EventBus } from '@senars/events';
import { systemClock } from '@senars/util/clock';
import { ambientRng } from '@senars/util/random';
import { ulid } from 'ulid';
import { ObserveTokens } from './di-tokens.js';
import { ExtensionRegistry } from './extension-registry.js';
import { registerObserveMigrations } from './migrations.js';

/**
 * Observe DI module - registers all observe-specific dependencies.
 *
 * The NAR-dependent services are lazy: they are resolved only by the commands
 * that need them, so `observe list` and `observe vgate audit` do not start the
 * NAR (and its LM provider) just to reach the filesystem.
 */
export const observeModule = createModule(async (container: Container) => {
  // Core infrastructure
  container.registerSingleton(Tokens.Logger, {
    useFactory: () => createLogger({ scope: 'observe', format: 'jsonl' }) as Logger,
  });

  container.registerSingleton(Tokens.EventBus, { useClass: EventBus });
  container.registerSingleton(Tokens.Clock, { useValue: systemClock });
  container.registerSingleton(Tokens.RNG, { useValue: ambientRng });
  container.registerSingleton(Tokens.IDGenerator, {
    useFactory: () => ({ generate: () => ulid() }),
  });

  // Extension Registry (Phase 2.1)
  container.registerSingleton(ObserveTokens.ExtensionRegistry, {
    useFactory: async () => {
      const registry = new ExtensionRegistry();
      // Register built-in schema migrations
      registerObserveMigrations(registry);
      return registry;
    },
  });

  // Observe services — lazy, created on first resolution
  container.registerSingleton(ObserveTokens.NAR, {
    useFactory: async () => {
      const { createNAR } = await import('@senars/nar');
      return createNAR();
    },
  });

  container.registerSingleton(ObserveTokens.LMService, {
    useFactory: async () => {
      const { createLMService } = await import('@senars/lm');
      return createLMService();
    },
  });

  container.registerSingleton(ObserveTokens.Agent, {
    useFactory: async (nar: any, lmService: any) => {
      const { createAgent } = await import('@senars/agent');
      return createAgent({ nar, lmService });
    },
    deps: [ObserveTokens.NAR, ObserveTokens.LMService],
  });

  container.registerSingleton(ObserveTokens.EpisodicMemory, {
    useFactory: async (agent: any) => agent.episodicMemory,
    deps: [ObserveTokens.Agent],
  });

  container.registerSingleton(ObserveTokens.RlfpLearner, {
    useFactory: async (agent: any) => agent.rlfpLearner,
    deps: [ObserveTokens.Agent],
  });

  // Aggregate deps object consumed by the CLI commands
  container.registerSingleton(ObserveTokens.ObserveDeps, {
    useFactory: async (
      nar: any,
      lmService: any,
      episodicMemory: any,
      rlfpLearner: any,
      extensionRegistry: any
    ) => ({ nar, lmService, episodicMemory, rlfpLearner, extensionRegistry }),
    deps: [
      ObserveTokens.NAR,
      ObserveTokens.LMService,
      ObserveTokens.EpisodicMemory,
      ObserveTokens.RlfpLearner,
      ObserveTokens.ExtensionRegistry,
    ],
  });
});

/**
 * Creates a fully configured observe container
 */
export async function createObserveContainer(): Promise<Container> {
  const container = new Container();
  await observeModule(container);
  return container;
}
