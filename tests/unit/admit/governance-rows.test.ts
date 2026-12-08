import { describe, expect, it } from 'vitest';
import { createRepertoire, isProtectedKind } from '../../../src/admit/repertoire';
import {
  admitOverlay,
  overlaySpecOf,
  pruneExpiredOverlays,
  totalOverlayDelta,
} from '../../../src/admit/overlays';
import { termParser } from '../../../src/terms';

/**
 * Governance absorption (TODO15 §1.6/S2d step 5, C24): governance kinds are
 * protected repertoire rows — only governance actors admit/update/remove
 * them; mission overlays live on the fold with expiry pruning as events.
 * The deleted governance module's singleton pair is gone.
 */
const term = termParser.parse('(cat --> animal)') as never;
const truth = { f: 0.8, c: 0.5 };

describe('protected governance rows', () => {
  it('refuses agent-actor admission of protected kinds, admits governance actors', () => {
    const repertoire = createRepertoire();
    expect(isProtectedKind('policy')).toBe(true);
    expect(isProtectedKind('belief')).toBe(false);
    expect(() =>
      repertoire.admit('p1', 'policy', term, truth, undefined, [], [], 'system')
    ).toThrow(/governance actor/);
    const artifact = repertoire.admit(
      'p1',
      'policy',
      term,
      truth,
      undefined,
      [],
      [],
      'governance-runner'
    );
    expect(artifact.protected).toBe(true);
    expect(artifact.version).toBe(1);
  });

  it('guards removal transitions and versions protected updates', () => {
    const repertoire = createRepertoire();
    repertoire.admit('p1', 'policy', term, truth, undefined, [], [], 'human-governor');
    expect(() => repertoire.demote('p1', 'agent demote', 'system')).toThrow(/governance actor/);
    expect(() => repertoire.retire('p1', 'agent retire', 'system')).toThrow(/governance actor/);

    const updated = repertoire.updateProtected('p1', { f: 0.9, c: 0.7 }, 'governance-runner');
    expect(updated.version).toBe(2);
    expect(updated.payloadTruth).toEqual({ f: 0.9, c: 0.7 });

    const replay = createRepertoire(undefined, repertoire.getEvents());
    expect(replay.get('p1')?.version).toBe(2);
    expect(replay.get('p1')?.payloadTruth).toEqual({ f: 0.9, c: 0.7 });
    expect(replay.get('p1')?.protected).toBe(true);
  });
});

describe('mission overlays on the fold', () => {
  const spec = {
    missionId: 'm1',
    target: 'focus-weight',
    delta: 0.25,
    provenance: { source: 'human-mission' as const, confidence: 0.9 },
    expiresAt: 2_000,
  };

  it('admits, sums active deltas, and prunes expired as fold events', () => {
    const repertoire = createRepertoire();
    const artifact = admitOverlay(repertoire, 'o1', spec);
    expect(artifact.kind).toBe('mission-overlay');
    expect(overlaySpecOf(artifact)?.target).toBe('focus-weight');

    admitOverlay(repertoire, 'o2', { ...spec, delta: -0.1, expiresAt: 5_000 });
    expect(totalOverlayDelta(repertoire, 'focus-weight', 1_000)).toBeCloseTo(0.15, 10);
    expect(totalOverlayDelta(repertoire, 'focus-weight', 3_000)).toBeCloseTo(-0.1, 10); // o1 expired

    expect(pruneExpiredOverlays(repertoire, 3_000)).toEqual(['o1']);
    expect(repertoire.get('o1')?.status).toBe('retired');
    expect(totalOverlayDelta(repertoire, 'focus-weight', 3_000)).toBeCloseTo(-0.1, 10);

    const replay = createRepertoire(undefined, repertoire.getEvents());
    expect(replay.get('o1')?.status).toBe('retired');
    expect(totalOverlayDelta(replay, 'focus-weight', 3_000)).toBeCloseTo(-0.1, 10);
  });

  it('honors scope filters', () => {
    const repertoire = createRepertoire();
    admitOverlay(repertoire, 'o1', { ...spec, scope: { focusIds: ['f1'] } });
    expect(totalOverlayDelta(repertoire, 'focus-weight', 1_000, { focusId: 'f1' })).toBeCloseTo(0.25, 10);
    expect(totalOverlayDelta(repertoire, 'focus-weight', 1_000, { focusId: 'f2' })).toBe(0);
  });
});
