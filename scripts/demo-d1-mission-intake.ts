#!/usr/bin/env tsx

/** D1 — Mission Intake: perception → grounding → belief formation from natural language. Seed: 42 */

import { configDigest } from '@senars/config/digest';
import type { Term } from '@senars/terms/kernel-terms';
import { TaskType } from '@senars/kernel/types';
import { createEconomyStateFromEnv } from '@senars/economy/index';
import { createFacultyRegistry } from '@senars/faculties/index';
import { createEnv } from '@senars/kernel/env';
import { createLogStore } from '@senars/log/store';
import { createCognitiveLoop } from '@senars/loop/index';
import { createOracleRegistry } from '@senars/oracles/oracle';

async function main() {
  const seed = 42;
  const logStore = createLogStore({ dir: '.data/demo-d1', segmentSize: 10_000_000 });
  await logStore.open();

  const core = { seed };
  const env = createEnv({
    ...core,
    oracles: createOracleRegistry(),
    faculties: createFacultyRegistry(),
  });
  const loop = createCognitiveLoop(
    env,
    null as any,
    null as any,
    createFacultyRegistry(),
    createOracleRegistry(),
    {
      maxIterations: 5,
      recordEnabled: true,
      contractsEnabled: false,
      repairEnabled: false,
      selfModelEnabled: false,
    }
  );

  // Inject a simple task
  const economyState = createEconomyStateFromEnv(env, {});
  const task = {
    id: 'task-1',
    type: TaskType.GOAL,
    priority: 1,
    term: { toString: () => 'Navigate to target zone' } as unknown as Term,
    kind: 'goal' as const,
    truth: { f: 1, c: 0.9 },
    weight: 1,
    activation: 1,
    source: 'perception' as const,
    createdAt: env.clock.now(),
    lastAccessed: env.clock.now(),
    accessCount: 0,
    dependencies: [],
    derived: false,
    tags: ['grounding'],
  };
  loop.getContext().economyState = {
    ...economyState,
    tasks: new Map(economyState.tasks).set(task.id, task),
  };
  loop.getContext().economyState.bags.get('belief')?.add(task.id);

  await loop.run(5);
  await loop.close();
  await logStore.close();

  const digest = configDigest('d1', { demo: 'd1', seed, steps: 5 });
  console.log(JSON.stringify({ demo: 'd1', seed, digest, steps: 5 }, null, 2));
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
