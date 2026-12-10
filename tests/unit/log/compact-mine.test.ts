/**
 * Log compaction selection + surprise mining (TODO17 P6 wiring) — exercised
 * against the real in-memory log store: old low-confidence tasks without
 * derivations are selected for compaction; gate failures and extreme-truth
 * derivations surface as surprises.
 */
import { createInMemoryLogStore } from '@senars/log';
import { selectEntriesToCompact, defaultCompactionPolicy } from '@senars/log/compact';
import { mineSurprises } from '@senars/log/mine';
import { describe, expect, it } from 'vitest';

describe('selectEntriesToCompact', () => {
  it('selects only old, low-confidence, derivation-free tasks', () => {
    const now = 1_000_000_000;
    const day = 86_400_000;
    const tasks = new Map([
      [1, { ts: now - 40 * day, truth: { f: 0.5, c: 0.05 }, derives: [] }],
      [2, { ts: now - 40 * day, truth: { f: 0.5, c: 0.9 }, derives: [] }],
      [3, { ts: now - 1 * day, truth: { f: 0.5, c: 0.05 }, derives: [] }],
      [4, { ts: now - 40 * day, truth: { f: 0.5, c: 0.05 }, derives: [99] }],
    ]);
    const selected = selectEntriesToCompact(tasks as never, defaultCompactionPolicy, now);
    expect([...selected]).toEqual([1]);
  });
});

describe('mineSurprises over the in-memory store', () => {
  it('surfaces gate failures with context', async () => {
    const store = createInMemoryLogStore();
    await store.open();
    const base = { engine: 'nar', timestamp: Date.now(), correlationId: 'test-corr' };
    await store.append({
      ...base,
      type: 'derivation.accepted',
      payload: {
        derivationId: crypto.randomUUID(),
        ruleId: 'nal.deduction',
        premises: ['(cat --> animal)'],
        conclusion: '(cat --> living)',
        truth: { frequency: 0.995, confidence: 0.5 },
        evidenceLineage: [],
        independenceCheck: 'independent',
      },
    } as never);
    await store.append({
      ...base,
      type: 'gate.failed',
      payload: { gate: 'budget', detail: 'exhausted' },
    } as never);

    const surprises = await mineSurprises(store);
    const kinds = surprises.map((s) => s.kind);
    expect(kinds).toContain('gate-failure');
    const gate = surprises.find((s) => s.kind === 'gate-failure');
    expect(gate!.description).toContain('budget');
    expect(surprises.length).toBeGreaterThanOrEqual(1);
  });

  it('finds nothing in an empty log', async () => {
    const store = createInMemoryLogStore();
    await store.open();
    expect(await mineSurprises(store)).toEqual([]);
  });
});
