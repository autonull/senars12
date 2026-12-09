import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EpisodicMemory } from '@senars/agent';
import { Memory } from '@senars/memory';
import { MemoryQuery } from '@senars/query';
import { TermBuilder } from '@senars/terms';
import { fixedClock, systemClock } from '@senars/util/clock';
import { afterAll, describe, expect, it } from 'vitest';
import { checkCycleBudget } from '../../scripts/lib/core/cycles.js';

const NAR_DIR = join(import.meta.dirname, '../../packages/nar/src/');
/**
 * Code lines — the measure the M2 budget is actually about, matching
 * `todo20-monoliths`. Counting raw lines charged the module's doc comments and
 * blank spacing against its budget, so the two tests disagreed on the same file.
 */
const loc = (p: string) =>
  readFileSync(p, 'utf-8')
    .split('\n')
    .filter((line) => line.trim() !== '' && !/^\s*(\/\/|\/\*|\*)/.test(line)).length;

const dirs: string[] = [];
afterAll(async () => {
  for (const d of dirs) await rm(d, { recursive: true, force: true });
});

describe('Bench 91 — test hygiene & monolith paydown (REFACTOR.todo3 Phase A)', () => {
  it('M2 budget holds: core.ts under re-baselined LOC with facade extraction live', () => {
    // Re-baselined 2026-12-09 for package layout: monolith src/nar.ts (970)
    // became packages/nar/src/core.ts (measured 1041 code LOC); the facade
    // extraction is asserted by the import itself, not the old number.
    expect(loc(join(NAR_DIR, 'core.ts'))).toBeLessThan(1100);
    const core = readFileSync(join(NAR_DIR, 'core.ts'), 'utf-8');
    expect(core).toContain("from '@senars/facade/index'");
    expect(
      readFileSync(join(import.meta.dirname, '../../packages/facade/src/index.ts'), 'utf-8')
    ).toContain('export const initializeLMRules');
  });

  it('Clock injection: MemoryQuery ranking deterministic under pinned time (100 runs)', async () => {
    const mem = new Memory({ maxConcepts: 100, activationDecayRate: 0.01 });
    mem.addConcept(TermBuilder.atom('cat')).writeAttention({ reason: 'assign', value: 0.9 });
    mem.addConcept(TermBuilder.atom('catalog')).writeAttention({ reason: 'assign', value: 0.7 });
    const ep = new EpisodicMemory({
      basePath: await mkdtemp(join(tmpdir(), 'bench91-')).then((d) => (dirs.push(d), d)),
      clock: fixedClock(1_700_000_000_000),
    });
    await ep.log('dialogue', 'cat saga', { id: 'ep-1' });
    await ep.log('input', 'dog walk', { id: 'ep-2' });
    const q = new MemoryQuery({ memory: mem, episodic: ep, clock: fixedClock(1_700_000_000_000) });

    const first = await q.search({ concept: 'cat', limit: 10 });
    for (let i = 0; i < 100; i++) {
      const again = await q.search({ concept: 'cat', limit: 10 });
      expect(again.map((r) => r.score)).toEqual(first.map((r) => r.score));
      expect(again.map((r) => r.episode?.id ?? r.concept?.term.toString())).toEqual(
        first.map((r) => r.episode?.id ?? r.concept?.term.toString())
      );
    }
  });

  it('the system clock is the zero-cost production default', () => {
    const before = Date.now();
    const t = systemClock();
    expect(t).toBeGreaterThanOrEqual(before);
    expect(fixedClock(42)()).toBe(42);
  });

  it('the cycle ratchet fails in both directions — new cycles and forgotten slack', () => {
    expect(checkCycleBudget(4, 4)).toEqual({ ok: true });
    expect(checkCycleBudget(3, 4)).toEqual({ ok: false, reason: 'slack', slack: 1 });
    const regression = checkCycleBudget(6, 4, ['a', 'b', 'c', 'd', 'e', 'f']);
    expect(regression).toMatchObject({ ok: false, reason: 'regression', over: 2 });
    expect(
      regression.ok === false && regression.reason === 'regression' && regression.chains
    ).toEqual(['e', 'f']);
  });
});
