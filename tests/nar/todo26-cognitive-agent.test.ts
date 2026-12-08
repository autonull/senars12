import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCognitiveAgent } from '@senars/agent';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('TODO26 T1 — createCognitiveAgent demo @load-sensitive', () => {
  let stateDir: string;

  beforeEach(async () => {
    stateDir = await mkdtemp(join(tmpdir(), 'todo26-agent-'));
  });

  afterEach(async () => {
    await rm(stateDir, { recursive: true, force: true });
  });

  // Load-sensitive: this builds a full cognitive agent twice (checkpoint, then
  // resume) and runs under the whole suite's parallel load, where it measures
  // ~5s in isolation and well past 15s under contention. Its sibling in
  // tests/nar/rl/parity/stress-boundary.test.ts sets its own timeout for the
  // same reason; this one had no timeout override and inherited the 15s default.
  it('teach/ask/checkpoint/resume equivalence', { timeout: 180000 }, async () => {
    const agent = await createCognitiveAgent({ preset: 'chat', statePath: stateDir });
    await agent.teach('(cat-->animal). %1.00;0.90%');
    const a = await agent.ask('(cat-->animal)?');

    await agent.checkpoint();
    await agent.stop();

    const agent2 = await createCognitiveAgent({ preset: 'chat', resume: true, statePath: stateDir });
    const a2 = await agent2.ask('(cat-->animal)?');
    await agent2.stop();

    // Compare stripped answers (no provenance fields)
    expect(a.conclusion).toBe(a2.conclusion);
    expect(a.truth.f).toBeCloseTo(a2.truth.f, 3);
    expect(a.truth.c).toBeCloseTo(a2.truth.c, 3);
    expect(a.reputation).toBe(a2.reputation);
  });
});
