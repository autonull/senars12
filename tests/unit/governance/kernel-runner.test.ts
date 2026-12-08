import { describe, expect, it } from 'vitest';
import { runKernelBattery } from '../../../src/governance/kernel-runner';
import { ProposalLifecycle, type ProposalBoundary } from '../../../src/proposal/lifecycle';
import { StampStore } from '../../../src/kernel/stamp';
import type { CognitiveEvent } from '../../../src/schemas/cognitive-events';
import type { ContentProposal } from '../../../src/schemas/proposal';
import { PROPOSAL_SCHEMA_VERSION } from '../../../src/schemas/proposal';

/**
 * Kernel-tier governance (TODO15 §1.3/S5.1–S5.3): only human-tier proposals
 * with external-runner + law-battery + replay-equivalence evidence (fresh
 * within the weeks window) may commit, after cosign; the receipt replays
 * from genesis events. Faculty/self-tool tiers are REJECT at the row.
 */
const passingBattery = () =>
  runKernelBattery({
    runLaws: () => true,
    replayEquivalent: () => true,
  });

const kernelProposal = (stampRefs: readonly string[], source = 'human:operator'): ContentProposal => ({
  proposalId: 'kernel-change-1',
  schemaVersion: PROPOSAL_SCHEMA_VERSION,
  baseRevision: 0,
  cyclesPerProposal: 1,
  issuedAtCycle: 0,
  kind: 'content',
  references: [],
  source,
  mutationClass: 'kernel',
  effects: { writes: ['kernel-table'], egress: [] },
  stampRefs: [...stampRefs],
  payload: { taskType: 'belief', term: '(kernel --> frozen)' },
});

const bound = (store: StampStore, now?: number): ProposalBoundary => ({
  resolves: () => true,
  resolveStamp: (id) => store.get(id),
  trustTable: { 'external-runner': 0.9, 'law-battery': 0.9, 'replay-equivalence': 0.9 },
  ...(now !== undefined ? { now: () => now } : {}),
});

describe('runKernelBattery', () => {
  it('mints typed evidence stamps only on pass', async () => {
    const passed = await passingBattery();
    expect(passed.passed).toBe(true);
    expect(passed.stamps.map((s) => s.evidenceRefs[0]!.kind)).toEqual([
      'external-runner',
      'law-battery',
      'replay-equivalence',
    ]);

    const failed = await runKernelBattery({ runLaws: () => true, replayEquivalent: () => false });
    expect(failed.passed).toBe(false);
    expect(failed.stamps).toEqual([]);
  });
});

describe('kernel-tier admission', () => {
  it('human + battery evidence + cosign commits; receipt replays from genesis', async () => {
    const battery = await passingBattery();
    const store = new StampStore();
    for (const stamp of battery.stamps) store.add(stamp);
    const events: CognitiveEvent[] = [];
    const lifecycle = new ProposalLifecycle(undefined, (e) => events.push(e));

    lifecycle.submit(kernelProposal(battery.stamps.map((s) => s.id)));
    const [verdict] = lifecycle.admit(bound(store));
    if (!verdict || !('pendingCosign' in verdict)) throw new Error('expected pendingCosign hold');
    expect(lifecycle.commit(verdict)).toBe(-1);

    const approved = lifecycle.cosign('kernel-change-1');
    if (!approved) throw new Error('expected cosign approval');
    expect(lifecycle.commit(approved)).toBe(1);

    // Receipt replayable from genesis: rebuild lifecycles from the event stream.
    const replayed = ProposalLifecycle.fromEvents(events);
    expect(replayed.stats().revision).toBe(1);
    expect(replayed.stats().admitted).toBe(1);
  });

  it('faculty tier is REJECT at the kernel row', () => {
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(kernelProposal([], 'faculty:worker'));
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('policy');
  });

  it('missing required evidence kinds refuse at the trust floor', async () => {
    const battery = await passingBattery();
    const store = new StampStore();
    store.add(battery.stamps[0]!); // external-runner only
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(kernelProposal([battery.stamps[0]!.id]), bound(store));
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('trust-floor');
  });

  it('evidence older than the weeks window refuses validation', async () => {
    const battery = await passingBattery();
    const store = new StampStore();
    for (const stamp of battery.stamps) store.add(stamp);
    const lifecycle = new ProposalLifecycle();
    const verdict = lifecycle.judge(
      kernelProposal(battery.stamps.map((s) => s.id)),
      bound(store, 604_800_000 + 1) // stamps minted at ts=0 (deterministic clock)
    );
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('validation');
  });
});
