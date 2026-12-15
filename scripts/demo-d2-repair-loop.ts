#!/usr/bin/env tsx

/** D2 — Repair Loop: contradiction detection → repair → re-derive. Seed: 123 */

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
  const seed = 123;
  const logStore = createLogStore({ dir: '.data/demo-d2', segmentSize: 10_000_000 });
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
      maxIterations: 10,
      recordEnabled: true,
      contractsEnabled: false,
      repairEnabled: true,
      selfModelEnabled: false,
    }
  );

  // Inject contradictory beliefs as tasks
  const economyState = createEconomyStateFromEnv(env, {});
  const task1 = {
    id: 'task-1',
    type: TaskType.BELIEF,
    priority: 1,
    term: { toString: () => 'Target at (5,5)' } as unknown as Term,
    kind: 'belief' as const,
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
  const task2 = {
    id: 'task-2',
    type: TaskType.BELIEF,
    priority: 1,
    term: { toString: () => 'Target at (10,10)' } as unknown as Term,
    kind: 'belief' as const,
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
    tasks: new Map(economyState.tasks).set(task1.id, task1).set(task2.id, task2),
  };
  loop.getContext().economyState.bags.get('belief')?.add(task1.id);
  loop.getContext().economyState.bags.get('belief')?.add(task2.id);

  await loop.run(10);
  await loop.close();
  await logStore.close();

  const digest = configDigest('d2', { demo: 'd2', seed, steps: 10 });
  console.log(JSON.stringify({ demo: 'd2', seed, digest, steps: 10 }, null, 2));
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
