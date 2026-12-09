import { describe, expect, it } from 'vitest';
import { ProposalLifecycle, type ProposalBoundary } from '@senars/proposal/lifecycle';
import { evaluatePolicy } from '@senars/proposal/policy-dsl';
import type { DSLExpr, DSLProgram } from '@senars/admit/dsl';
import { createRootStamp, StampStore } from '@senars/kernel/stamp';
import type { MutationClassDescriptor } from '@senars/kernel/admission';
import type { ContentProposal } from '@senars/schemas/proposal';
import { PROPOSAL_SCHEMA_VERSION } from '@senars/schemas/proposal';

/**
 * Stage-5 DSL policy (TODO15 §1.2/S2c step c): rows declare `policyDsl`; the
 * program evaluates over {trustCeiling, sourceTier, standing} with
 * comparison-only host functions — `admit` and friends are refused before
 * execution, errors and non-true results refuse fail-closed.
 */
const program = (body: DSLExpr[]): DSLProgram => ({
  id: 'policy/probe',
  name: 'probe',
  body,
  metadata: {},
});

const trustAtLeast = (floor: number): DSLProgram =>
  program([
    {
      type: 'op',
      op: 'gte',
      args: [
        { type: 'var', name: 'trustCeiling' },
        { type: 'const', value: floor },
      ],
    },
  ]);

describe('evaluatePolicy', () => {
  it('holds at the floor and refuses below it', () => {
    expect(evaluatePolicy(trustAtLeast(0.5), { trustCeiling: 0.5 }).ok).toBe(true);
    const below = evaluatePolicy(trustAtLeast(0.5), { trustCeiling: 0.4 });
    expect(below).toEqual({ ok: false, detail: 'policy predicate did not hold' });
  });

  it('refuses when a referenced context value is unset (fail-closed)', () => {
    expect(evaluatePolicy(trustAtLeast(0.5), {}).ok).toBe(false);
  });

  it('refuses effectful host calls before execution', () => {
    const admitProgram = program([
      {
        type: 'admit',
        kind: 'belief',
        term: '(cat --> animal)' as never,
        truth: { f: 1, c: 1 } as never,
      },
    ]);
    const outcome = evaluatePolicy(admitProgram, { trustCeiling: 1 });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.detail).toContain('admit');
  });

  it('provides the risk–verdict default library', () => {
    const allowIrreversibleProved = program([
      {
        type: 'op',
        op: 'eq',
        args: [
          {
            type: 'call',
            fn: 'risk-verdict',
            args: [
              { type: 'const', value: 'irreversible' },
              { type: 'const', value: 'proved' },
            ],
          },
          { type: 'const', value: 'allow' },
        ],
      },
    ]);
    const escalateIrreversibleUnknown = program([
      {
        type: 'op',
        op: 'eq',
        args: [
          {
            type: 'call',
            fn: 'risk-verdict',
            args: [
              { type: 'const', value: 'irreversible' },
              { type: 'const', value: 'unknown' },
            ],
          },
          { type: 'const', value: 'allow' },
        ],
      },
    ]);
    expect(evaluatePolicy(allowIrreversibleProved, {}).ok).toBe(true);
    expect(evaluatePolicy(escalateIrreversibleUnknown, {}).ok).toBe(false);
  });

  it('refuses empty programs and unevaluable calls instead of throwing', () => {
    expect(evaluatePolicy(program([]), { trustCeiling: 1 }).ok).toBe(false);
    const boom = program([{ type: 'call', fn: 'no-such-function', args: [] }]);
    const outcome = evaluatePolicy(boom, {});
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.detail).toContain('policy evaluation failed');
  });
});

describe('judge stage-5 policyDsl', () => {
  const knobRow: MutationClassDescriptor = {
    id: 'knob',
    allowedPorts: ['knob-values'],
    barredFrom: [],
    protected: false,
    reversible: true,
    clock: 'hours',
    tierBySource: { faculty: 'AUTO_MERGE' },
    minTrust: 0,
    collapseRule: 'min',
    requiredEvidenceKinds: [],
    evidenceKinds: [],
    budgetDims: ['cycles'],
    queuePolicy: 'drop-oldest',
    maxEffectAttempts: 3,
    pendingTtlMs: 3600000,
    policyDsl: 'policy/knob-v1',
  };

  const knobProposal = (stampRefs: readonly string[] = []): ContentProposal => ({
    proposalId: 'policy-probe',
    schemaVersion: PROPOSAL_SCHEMA_VERSION,
    baseRevision: 0,
    cyclesPerProposal: 1,
    issuedAtCycle: 0,
    kind: 'content',
    references: [],
    mutationClass: 'knob',
    effects: { writes: ['knob-values'], egress: [] },
    stampRefs: [...stampRefs],
    payload: { taskType: 'belief', term: '(cat --> animal)' },
  });

  const bound = (store: StampStore, ceiling: number): ProposalBoundary => ({
    resolves: () => true,
    resolveStamp: (id) => store.get(id),
    trustTable: { shadow: ceiling },
    resolvePolicy: (ref) => (ref === 'policy/knob-v1' ? trustAtLeast(0.5) : undefined),
  });

  const shadowStore = () => {
    const store = new StampStore();
    const stamp = createRootStamp({ evidenceRefs: [{ kind: 'shadow', originId: 'run-1' }] });
    store.add(stamp);
    return { store, stamp };
  };

  it('admits when the DSL predicate holds over the computed trust ceiling', () => {
    const { store, stamp } = shadowStore();
    const lifecycle = new ProposalLifecycle(undefined, () => {}, { classTable: [knobRow] });
    expect(lifecycle.judge(knobProposal([stamp.id]), bound(store, 0.6)).admitted).toBe(true);
  });

  it('refuses policy when the ceiling falls below the predicate floor', () => {
    const { store, stamp } = shadowStore();
    const lifecycle = new ProposalLifecycle(undefined, () => {}, { classTable: [knobRow] });
    const verdict = lifecycle.judge(knobProposal([stamp.id]), bound(store, 0.4));
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('policy');
  });

  it('refuses a declared policy that cannot be resolved', () => {
    const { store, stamp } = shadowStore();
    const lifecycle = new ProposalLifecycle(undefined, () => {}, { classTable: [knobRow] });
    // bound() supplies the resolver; strip it to model an unbound boundary.
    const { resolvePolicy: _resolver, ...unbound } = bound(store, 0.9);
    const verdict = lifecycle.judge(knobProposal([stamp.id]), unbound);
    expect(verdict.admitted).toBe(false);
    if (!verdict.admitted) expect(verdict.reason).toBe('policy');
  });

  it('rows without policyDsl keep the existing path', () => {
    const { policyDsl: _drop, ...plain } = knobRow;
    const lifecycle = new ProposalLifecycle(undefined, () => {}, { classTable: [plain] });
    expect(lifecycle.judge(knobProposal()).admitted).toBe(true);
  });
});

import { MUTATION_CLASS_TABLE } from '@senars/governance/mutation-classes';
import { resolvePolicyProgram } from '@senars/proposal/policy-dsl';

/**
 * TODO16 §1.7/P7: the first `policyDsl` rows are protected genome
 * artifacts (knob/head → standing floor, policy → trust floor), resolved
 * by the production registry and judged against bound standing.
 */
describe('declared policyDsl rows (P7)', () => {
  const row = (id: string) => MUTATION_CLASS_TABLE.find((r) => r.id === id);

  it('knob/head/policy rows declare the standing floor; trust-floor program is declared for evidence-gated rows', () => {
    expect(row('knob')?.policyDsl).toBe('policy/standing-floor-v1');
    expect(row('head')?.policyDsl).toBe('policy/standing-floor-v1');
    expect(row('policy')?.policyDsl).toBe('policy/standing-floor-v1');
    expect(resolvePolicyProgram('policy/standing-floor-v1')).toBeDefined();
    expect(resolvePolicyProgram('policy/trust-floor-v1')).toBeDefined();
    expect(resolvePolicyProgram('policy/undeclared-v9')).toBeUndefined();
  });

  it('production programs evaluate standing/trust floors fail-closed', () => {
    const standing = resolvePolicyProgram('policy/standing-floor-v1')!;
    expect(evaluatePolicy(standing, { standing: 1 }).ok).toBe(true);
    expect(evaluatePolicy(standing, { standing: 0.5 }).ok).toBe(false);
    expect(evaluatePolicy(standing, {}).ok).toBe(false);
    const trust = resolvePolicyProgram('policy/trust-floor-v1')!;
    expect(evaluatePolicy(trust, { trustCeiling: 0.5 }).ok).toBe(true);
    expect(evaluatePolicy(trust, { trustCeiling: 0.4 }).ok).toBe(false);
  });

  const knobProposalWithSource = (stampId: string): ContentProposal => ({
    proposalId: 'p7-knob',
    schemaVersion: PROPOSAL_SCHEMA_VERSION,
    baseRevision: 0,
    cyclesPerProposal: 1,
    issuedAtCycle: 0,
    kind: 'content',
    references: [],
    mutationClass: 'knob',
    effects: { writes: ['knob-values'], egress: [] },
    stampRefs: [stampId],
    source: 'faculty:probe',
    payload: { taskType: 'belief', term: '(cat --> animal)' },
  });

  const judgeKnob = (standing: number) => {
    const store = new StampStore();
    const stamp = createRootStamp({ evidenceRefs: [{ kind: 'shadow', originId: 'run-1' }] });
    store.add(stamp);
    const lifecycle = new ProposalLifecycle(undefined, () => {});
    return lifecycle.judge(knobProposalWithSource(stamp.id), {
      resolves: () => true,
      resolveStamp: (id) => store.get(id),
      trustTable: { shadow: 0.9 },
      resolvePolicy: resolvePolicyProgram,
      standingOf: () => standing,
    });
  };

  it('admits a knob proposal at neutral standing, refuses at decayed standing', () => {
    expect(judgeKnob(1).admitted).toBe(true);
    const refused = judgeKnob(0.5);
    expect(refused.admitted).toBe(false);
    if (!refused.admitted) expect(refused.reason).toBe('policy');
  });
});
