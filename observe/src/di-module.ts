import { Container, createModule } from '@senars/util/di';
import type { Logger } from '@senars/util/logger';
import { createLogger } from '@senars/util/logger';
import { EventBus } from '@senars/events';
import { systemClock } from '@senars/util/clock';
import { ambientRng } from '@senars/util/random';
import { ulid } from 'ulid';

/**
 * Observe DI module - registers all observe-specific dependencies
 */
export const observeModule = createModule(async (container: Container) => {
  // Core infrastructure
  container.registerSingleton(
    { name: 'Logger', __brand: undefined } as any,
    { useFactory: () => createLogger({ scope: 'observe', format: 'jsonl' }) }
  );

  container.registerSingleton(
    { name: 'EventBus', __brand: undefined } as any,
    { useClass: EventBus }
  );

  container.registerSingleton(
    { name: 'Clock', __brand: undefined } as any,
    { useValue: systemClock }
  );

  container.registerSingleton(
    { name: 'RNG', __brand: undefined } as any,
    { useValue: ambientRng }
  );

  container.registerSingleton(
    { name: 'IDGenerator', __brand: undefined } as any,
    { useFactory: () => ({ generate: () => ulid() }) }
  );

  // Observe-specific services would be registered here
  // e.g., CheckRunner, ProgramExecutor, RepairExecutor, etc.
});

/**
 * Creates a fully configured observe container
 */
export async function createObserveContainer(): Promise<Container> {
  const container = new Container();
  await observeModule(container);
  return container;
}