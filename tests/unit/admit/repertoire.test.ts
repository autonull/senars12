import { describe, expect, it } from 'vitest';
import { Repertoire, standingModeOf } from '@senars/admit/repertoire';
import { createRootStamp } from '@senars/kernel/stamp';
import { termParser } from '@senars/terms';

/**
 * Repertoire-as-fold + payload/standing split (TODO15 §1.6/S2d steps 1–3):
 * genome status/kind vocabulary, events as the fold input (replay rebuilds
 * the indexes), identity kinds aliasing payload truth as standing, separate
 * kinds discounted by the justification trust ceiling.
 */
const term = termParser.parse('(cat --> animal)');
const truth = { f: 0.8, c: 0.5 };

describe('repertoire vocabularies + standing split', () => {
  it('identity kinds alias payload truth; separate kinds discount by justification ceiling', () => {
    expect(standingModeOf('belief')).toBe('identity');
    expect(standingModeOf('rule')).toBe('separate');

    const repertoire = new Repertoire();
    const belief = repertoire.admit('b1', 'belief', term, truth, undefined);
    expect(belief.payloadTruth).toEqual(truth);
    expect(belief.standing).toBe(belief.payloadTruth); // one field, aliased

    const stamp = createRootStamp({
      evidenceRefs: [{ kind: 'PRIMARY', originId: 'obs-1' }],
    });
    const rule = repertoire.admit('r1', 'rule', term, truth, stamp);
    expect(rule.payloadTruth).toEqual(truth);
    expect(rule.standing).not.toBe(rule.payloadTruth);
    expect(rule.standing.f).toBe(truth.f);
    expect(rule.standing.c).toBeCloseTo(truth.c * 0.9, 10); // PRIMARY ceiling
  });

  it('separate kinds without justification earn no standing', () => {
    const repertoire = new Repertoire();
    const rule = repertoire.admit('r2', 'rule', term, truth, undefined);
    expect(rule.standing.c).toBe(0);
  });
});

describe('repertoire fold replay', () => {
  it('rebuilds indexes and statuses from the event stream alone', () => {
    const stamp = createRootStamp({
      evidenceRefs: [{ kind: 'PRIMARY', originId: 'obs-1' }],
    });
    const live = new Repertoire();
    live.admit('a', 'belief', term, truth, undefined);
    live.admit('b', 'rule', term, truth, stamp);
    live.demote('b', 'accuracy drop');
    live.promote('b', 'recovered');
    live.quarantine('a', 'contradiction');
    live.retire('b', 'superseded');

    const replay = new Repertoire(undefined, live.getEvents());
    expect(replay.get('a')?.status).toBe('quarantined');
    expect(replay.get('b')?.status).toBe('retired');
    expect(replay.get('b')?.standing.c).toBeCloseTo(truth.c * 0.9, 10);
    expect(replay.getByStatus('retired').map((x) => x.id)).toEqual(['b']);
    expect(replay.getByStatus('admitted')).toEqual([]);
    expect(replay.getByKind('belief').map((x) => x.id)).toEqual(['a']);
    expect(replay.getStats()).toMatchObject({
      total: 2,
      events: 6,
      byStatus: { quarantined: 1, retired: 1 },
    });
  });

  it('retire moves the id out of the admitted index (previous-status set)', () => {
    const repertoire = new Repertoire();
    repertoire.admit('x', 'skill', term, truth, undefined);
    repertoire.retire('x', 'old');
    expect(repertoire.getByStatus('admitted').map((a) => a.id)).toEqual([]);
    expect(repertoire.getByStatus('retired').map((a) => a.id)).toEqual(['x']);
  });

  it('rollback of the admit event removes the artifact, replay included', () => {
    const live = new Repertoire();
    live.admit('y', 'plan', term, truth, undefined);
    live.rollback('y');
    expect(live.get('y')).toBeUndefined();

    const replay = new Repertoire(undefined, live.getEvents());
    expect(replay.get('y')).toBeUndefined();
    expect(replay.getStats().total).toBe(0);
  });
});

describe('evidence vector carriage (S2b)', () => {
  it('stores the adopted vector on the artifact and rebuilds it on replay', () => {
    const live = new Repertoire();
    live.admit('ev1', 'belief', term, truth, undefined, [], [], 'system', undefined, {
      INPUT: { f: 0.8, c: 0.9 },
    });
    expect(live.get('ev1')?.evidence).toEqual({ INPUT: { f: 0.8, c: 0.9 } });
    const replay = new Repertoire(undefined, live.getEvents());
    expect(replay.get('ev1')?.evidence).toEqual({ INPUT: { f: 0.8, c: 0.9 } });
  });

  it('re-admission revises within kinds instead of replacing the vector', () => {
    const repertoire = new Repertoire();
    repertoire.admit('ev2', 'belief', term, truth, undefined, [], [], 'system', undefined, {
      INPUT: { f: 0.8, c: 0.9 },
    });
    repertoire.admit('ev2', 'belief', term, truth, undefined, [], [], 'system', undefined, {
      INPUT: { f: 0.6, c: 0.5 },
      DERIVED: { f: 0.7, c: 0.4 },
    });
    const evidence = repertoire.get('ev2')?.evidence;
    expect(evidence?.['DERIVED']).toEqual({ f: 0.7, c: 0.4 });
    // INPUT revised within kind — not the raw second observation.
    expect(evidence?.['INPUT']).not.toEqual({ f: 0.6, c: 0.5 });
  });
});
