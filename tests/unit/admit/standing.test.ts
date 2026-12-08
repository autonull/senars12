import { describe, expect, it } from 'vitest';
import {
  decayStanding,
  foldStanding,
  mineOutcomes,
  standingPolicy,
  type StandingDeps,
  type StandingOutcome,
} from '../../../src/admit/standing';
import { createRepertoire } from '../../../src/admit/repertoire';
import { Truth } from '../../../src/kernel/truth';
import { createRootStamp } from '../../../src/kernel/stamp';
import { mintCognitiveEvent } from '../../../src/schemas/cognitive-events';
import { termParser } from '../../../src/terms';

/**
 * Standing fold (TODO15 §1.7/S4.1): outcome evidence revises standing via
 * Truth.revision — monotonic under success, self-evidence contributes 0,
 * episodes count once, decay is query-time only. Repertoire wiring applies
 * demote/revert/promote thresholds with hysteresis as fold events.
 */
const deps = (overrides: Partial<StandingDeps> = {}): StandingDeps => ({
  ceilingOf: () => 1,
  isIndependent: () => true,
  ...overrides,
});

const outcome = (overrides: Partial<StandingOutcome>): StandingOutcome => ({
  artifactId: 'a1',
  episodeId: 'e1',
  outcome: 'success',
  weight: 1,
  evidenceKind: 'admission',
  stampIds: [],
  ...overrides,
});

describe('foldStanding', () => {
  it('success raises confidence monotonically; failure lowers frequency', () => {
    const initial = Truth.create(0.5, 0.2);
    const afterSuccess = foldStanding(
      initial,
      [outcome({ episodeId: 'e1' }), outcome({ episodeId: 'e2' })],
      'a1',
      deps()
    );
    expect(afterSuccess.c).toBeGreaterThan(initial.c);

    const afterFailure = foldStanding(
      afterSuccess,
      [outcome({ episodeId: 'e3', outcome: 'failure' })],
      'a1',
      deps()
    );
    expect(afterFailure.f).toBeLessThan(afterSuccess.f);
  });

  it('self-evidence contributes exactly zero', () => {
    const initial = Truth.create(0.5, 0.3);
    const folded = foldStanding(
      initial,
      [outcome({})],
      'a1',
      deps({ isIndependent: () => false })
    );
    expect(folded).toEqual(initial);
  });

  it('zero-ceiling kinds contribute nothing; neutral is a no-op', () => {
    const initial = Truth.create(0.5, 0.3);
    expect(foldStanding(initial, [outcome({})], 'a1', deps({ ceilingOf: () => 0 }))).toEqual(initial);
    expect(foldStanding(initial, [outcome({ outcome: 'neutral' })], 'a1', deps())).toEqual(initial);
  });

  it('correlated outcomes in one episode count once (strongest only)', () => {
    const initial = Truth.create(0.5, 0.2);
    const both = foldStanding(
      initial,
      [outcome({ weight: 0.2 }), outcome({ weight: 1 })],
      'a1',
      deps()
    );
    const strongestOnly = foldStanding(initial, [outcome({ weight: 1 })], 'a1', deps());
    expect(both).toEqual(strongestOnly);
  });

  it('ignores outcomes for other artifacts', () => {
    const initial = Truth.create(0.5, 0.3);
    expect(foldStanding(initial, [outcome({ artifactId: 'other' })], 'a1', deps())).toEqual(initial);
  });

  it('decay halves confidence per half-life without mutating the fold', () => {
    const policy = standingPolicy('outcome-evidence-v1');
    const standing = Truth.create(0.8, 0.4);
    const decayed = decayStanding(standing, policy.halfLifeMs * 2, 0, policy);
    expect(decayed.f).toBe(0.8);
    expect(decayed.c).toBeCloseTo(0.1, 10);
    expect(standing.c).toBe(0.4);
  });
});

describe('mineOutcomes', () => {
  it('maps admission and derivation events to outcomes in log order', () => {
    const outcomes = mineOutcomes([
      mintCognitiveEvent('proposal.admitted', {
        engine: 'proposer',
        correlationId: 'c1',
        payload: { proposalId: 'p1', kind: 'content', schemaVersion: 1, baseRevision: 0, resultingRevision: 1 },
      }),
      mintCognitiveEvent('proposal.rejected', {
        engine: 'proposer',
        correlationId: 'c2',
        payload: { proposalId: 'p2', kind: 'rule', reason: 'effect-barred', detail: 'x', observedRevision: 1 },
      }),
      mintCognitiveEvent('derivation.accepted', {
        engine: 'kernel',
        correlationId: 'c3',
        payload: {
          derivationId: 'd1',
          ruleId: 'modus-ponens',
          conclusion: '(b-->c).',
          truth: { frequency: 1, confidence: 0.9 },
        },
      }),
    ]);
    expect(outcomes.map((o) => [o.artifactId, o.outcome])).toEqual([
      ['p1', 'success'],
      ['p2', 'failure'],
      ['modus-ponens', 'success'],
    ]);
  });
});

describe('repertoire reviseStanding', () => {
  const term = termParser.parse('(cat --> animal)') as never;

  it('revises separate-kind standing and demotes below threshold, promotes above hysteresis', () => {
    const repertoire = createRepertoire();
    const stamp = createRootStamp({ evidenceRefs: [{ kind: 'PRIMARY', originId: 'obs-1' }] });
    repertoire.admit('r1', 'rule', term, { f: 0.8, c: 0.5 }, stamp);
    const failures = (n: number, offset: number): StandingOutcome[] =>
      Array.from({ length: n }, (_, i) => ({
        artifactId: 'r1',
        episodeId: `fail-${offset + i}`,
        outcome: 'failure' as const,
        weight: 0.15,
        evidenceKind: 'admission',
        stampIds: [],
      }));

    repertoire.reviseStanding('r1', failures(8, 0), deps());
    expect(repertoire.get('r1')?.status).toBe('demoted');

    const successes = (n: number, offset: number): StandingOutcome[] =>
      Array.from({ length: n }, (_, i) => ({
        artifactId: 'r1',
        episodeId: `ok-${offset + i}`,
        outcome: 'success' as const,
        weight: 0.15,
        evidenceKind: 'admission',
        stampIds: [],
      }));
    repertoire.reviseStanding('r1', successes(12, 0), deps());
    expect(repertoire.get('r1')?.status).toBe('admitted');
  });

  it('identity kinds keep payloadTruth aliased to standing through revision', () => {
    const repertoire = createRepertoire();
    repertoire.admit('b1', 'belief', term, { f: 0.8, c: 0.5 }, undefined);
    repertoire.reviseStanding(
      'b1',
      [{ artifactId: 'b1', episodeId: 'e1', outcome: 'failure', weight: 1, evidenceKind: 'admission', stampIds: [] }],
      deps()
    );
    const artifact = repertoire.get('b1');
    expect(artifact?.standing).toBe(artifact?.payloadTruth);
    expect(artifact?.standing.f).toBeLessThan(0.8);
  });

  it('replay reproduces revised standing exactly', () => {
    const repertoire = createRepertoire();
    repertoire.admit('r1', 'rule', term, { f: 0.8, c: 0.5 }, undefined);
    repertoire.reviseStanding(
      'r1',
      [{ artifactId: 'r1', episodeId: 'e1', outcome: 'failure', weight: 1, evidenceKind: 'admission', stampIds: [] }],
      deps()
    );
    const replay = createRepertoire(undefined, repertoire.getEvents());
    expect(replay.get('r1')?.standing).toEqual(repertoire.get('r1')?.standing);
    expect(replay.get('r1')?.status).toBe(repertoire.get('r1')?.status);
  });

  it('standingAt decays at query time without mutating the fold', () => {
    const repertoire = createRepertoire();
    repertoire.admit('r1', 'rule', term, { f: 0.8, c: 0.5 }, undefined);
    const before = repertoire.get('r1')!.standing;
    const policy = standingPolicy('outcome-evidence-v1');
    const viewed = repertoire.standingAt('r1', repertoire.get('r1')!.createdAt + policy.halfLifeMs);
    expect(viewed?.c).toBeCloseTo(before.c * 0.5, 10);
    expect(repertoire.get('r1')!.standing).toEqual(before);
  });
});
