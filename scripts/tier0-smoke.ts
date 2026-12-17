#!/usr/bin/env tsx
/**
 * Tier 0 fresh-consumer smoke (TODO27 §3 #4): device-profile round-trip
 * `createAgent → chat() → recall()` with no LM latency. Episodic memory is
 * in-memory; pass criteria: chat finishes and recall finds the episode.
 *
 * Usage: pnpm exec tsx --tsconfig tsconfig.root.json scripts/tier0-smoke.ts
 */
import { createAgent, NARBuilder } from '@senars/agent';
import { EpisodicMemory } from '@senars/memory';

async function main(): Promise<void> {
  const episodicMemory = new EpisodicMemory();
  const wired = await NARBuilder.fromProfile('device').withMemory(episodicMemory).build();
  console.log(`device profile subsystems: ${wired.describe().subsystems.join(', ')}`);
  const agent = await createAgent({ nar: wired.nar, episodicMemory });
  let finish = '';
  let deltas = 0;
  for await (const evt of agent.chat('The codename is Zorblaxian kestrel. Remember it.')) {
    if (evt.kind === 'text-delta') deltas++;
    if (evt.kind === 'finish') finish = evt.text ?? '';
  }
  console.log(`chat: ${deltas} deltas, finish ${finish.length} chars`);
  const stored = await episodicMemory.getEpisodes({ limit: 50 });
  console.log(`episodes in store: ${stored.length}`);
  const hits = await agent.recall('Zorblaxian');
  console.log(`recall('Zorblaxian'): ${hits.length} hit(s)`);
  for (const hit of hits.slice(0, 3)) console.log(`  - ${hit.content.slice(0, 160)}`);
  await agent.stop();
  if (hits.length === 0) {
    console.error('FAIL: episode not recalled');
    process.exit(1);
  }
  console.log('PASS: episode recalled');
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
