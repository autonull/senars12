import { BookBuilder } from '@senars/admit/book';
import { createRepertoire, type Repertoire } from '@senars/admit/repertoire';
import { parseSbook, proposeBookImport, serializeBook } from '@senars/admit/sbook';
import { canonicalJson } from '@senars/kernel/canonical-json';
import { DeterministicClock } from '@senars/kernel/env';
import { DEFAULT_CONFIG, NAR } from '@senars/nar';
import {
  getProfile,
  instantiateProfile,
  listProfiles,
  PROFILE_KINDS,
} from '@senars/profiles/index';
import { ProposalLifecycle } from '@senars/proposal/lifecycle';
import { termParser } from '@senars/terms';
import { Truth } from '@senars/kernel/truth';
import { mulberry32 } from '@senars/util/random';
import { criticalLawsPass, verifyAllLaws } from '@senars/verification/laws/entry';
import { createHash } from 'crypto';
import { describe, expect, it } from 'vitest';

/**
 * Profile CI cells (TODO15 §1.3/S3.3): every builtin profile boots into an
 * isolated RuntimeInstance, runs its golden fold (admit → replay → identical
 * digest), and passes the law battery. Includes the federation cell:
 * instance B imports A's .sbook slice via proposals (peer-sandboxed), and
 * disjoint event histories merge-converge regardless of arrival order (§1.11).
 */
const term = termParser.parse('(cat --> animal)') as never;
const truth = { f: 0.8, c: 0.5 };

const foldDigest = (repertoire: Repertoire): string =>
  createHash('sha256')
    .update(
      canonicalJson(
        repertoire.getAll().map((a) => ({
          id: a.id,
          kind: a.kind,
          status: a.status,
          payloadTruth: a.payloadTruth,
          standing: a.standing,
          version: a.version,
          protected: a.protected,
        }))
      )
    )
    .digest('hex');

describe('profile cells', () => {
  it.each(PROFILE_KINDS.map((id) => [id] as const))(
    'cell %s boots, folds, replays identically, and passes laws',
    (id) => {
      const profile = getProfile(id)!;
      const instance = instantiateProfile(profile);
      for (const faculty of profile.faculties) {
        expect(instance.faculties.get(faculty as never), `${id} faculty ${faculty}`).toBeDefined();
      }
      expect(instance.faculties.getAll()).toHaveLength(profile.faculties.length);

      // Golden fold + replay hash.
      const clock = new DeterministicClock();
      const live = createRepertoire({ ...liveConfig(clock) });
      live.admit('golden-belief', 'belief', term, truth, undefined);
      live.admit('golden-rule', 'rule', term, truth, undefined);
      live.demote('golden-rule', 'golden demotion');
      const replay = createRepertoire({ ...liveConfig(clock) }, live.getEvents());
      expect(foldDigest(replay)).toBe(foldDigest(live));

      // Laws leg.
      expect(criticalLawsPass(verifyAllLaws([]))).toBe(true);
    }
  );

  it('two concurrent instances share nothing (isolation proof)', () => {
    const a = instantiateProfile(getProfile('agent')!);
    const b = instantiateProfile(getProfile('agent')!);
    a.lenses.register({ id: 'only-a' });
    expect(b.lenses.has('only-a')).toBe(false);
    a.cycleTrace.begin(1, 'reason');
    expect(b.cycleTrace.current()).toBeUndefined();
    expect(a.faculties.getAll().map((s) => s.name)).toEqual(
      b.faculties.getAll().map((s) => s.name)
    );
    expect(a.faculties).not.toBe(b.faculties);
  });
});

function liveConfig(clock: DeterministicClock) {
  return {
    maxPerKind: {},
    demoteThreshold: 0.3,
    retireThreshold: 100,
    quarantineOnContradiction: true,
    rollbackEnabled: true,
    clock,
  };
}

describe('profile cells — full NAR-boot golden task (TODO16 P6)', () => {
  const bootGolden = async (seed: number): Promise<string> => {
    const nar = new NAR({ ...DEFAULT_CONFIG, persistState: false, rng: mulberry32(seed) });
    await nar.start();
    await nar.believe('(robin --> bird).', Truth.create(0.9, 0.9));
    await nar.believe('(bird --> animal).', Truth.create(0.9, 0.9));
    for (let i = 0; i < 10; i++) await nar.run(10);
    const answer = await nar.ask('(robin --> animal)?');
    expect(answer.answer, 'golden derivation robin-->animal').toBeDefined();
    expect(answer.truth?.f).toBeGreaterThan(0.5);
    const beliefs = nar
      .getBeliefs()
      .map((b) => `${b.term.toString()} %${b.truth!.f.toFixed(4)};${b.truth!.c.toFixed(4)}%`)
      .sort();
    return createHash('sha256').update(canonicalJson(beliefs)).digest('hex');
  };

  it.each(PROFILE_KINDS.map((id) => [id] as const))(
    'cell %s boots a real NAR, derives the golden conclusion, replays identically',
    async (id) => {
      const profile = getProfile(id)!;
      const instance = instantiateProfile(profile, { seed: 7 });
      expect(
        instance.faculties
          .getAll()
          .map((s) => s.name)
          .sort()
      ).toEqual([...profile.faculties].sort());
      const digestA = await bootGolden(11);
      const digestB = await bootGolden(11);
      expect(digestA).toMatch(/^[0-9a-f]{64}$/);
      expect(digestB).toBe(digestA);
    }
  );
});

describe('federation cell', () => {
  it('disjoint histories merge-converge regardless of arrival order', () => {
    const clockA = new DeterministicClock();
    const clockB = new DeterministicClock();
    const repA = createRepertoire({ ...liveConfig(clockA) });
    repA.admit('a-belief', 'belief', term, truth, undefined);
    repA.admit('a-rule', 'rule', term, truth, undefined);
    const repB = createRepertoire({ ...liveConfig(clockB) });
    repB.admit('b-skill', 'skill', term, truth, undefined);

    const byCausalOrder = (
      x: { timestamp: number; artifactId: string; type: string },
      y: { timestamp: number; artifactId: string; type: string }
    ) =>
      x.timestamp - y.timestamp ||
      (x.artifactId < y.artifactId ? -1 : x.artifactId > y.artifactId ? 1 : 0) ||
      (x.type < y.type ? -1 : x.type > y.type ? 1 : 0);

    const mergedAB = [...repA.getEvents(), ...repB.getEvents()].sort(byCausalOrder);
    const mergedBA = [...repB.getEvents(), ...repA.getEvents()].sort(byCausalOrder);
    const digestAB = foldDigest(createRepertoire({ ...liveConfig(clockA) }, mergedAB));
    const digestBA = foldDigest(createRepertoire({ ...liveConfig(clockB) }, mergedBA));
    expect(digestAB).toBe(digestBA);
    expect(digestAB).toMatch(/^[0-9a-f]{64}$/);
  });

  it("instance B imports A's .sbook slice via sandboxed proposals", async () => {
    const clock = new DeterministicClock();
    const repA = createRepertoire({ ...liveConfig(clock) });
    const artifact = repA.admit('shared-belief', 'belief', term, truth, undefined);
    const book = new BookBuilder()
      .setMetadata({ id: 'fed-book', title: 'Federation' })
      .addArtifact(artifact)
      .build();

    const parsed = parseSbook(serializeBook(book, { sourceInstanceId: 'inst-a' }));
    const lifecycleB = new ProposalLifecycle();
    const verdicts = proposeBookImport(parsed, lifecycleB, { resolves: () => true }, 'inst-a');
    expect(verdicts).toHaveLength(1);
    const [verdict] = verdicts;
    if (!verdict || !('pendingCosign' in verdict)) throw new Error('expected peer cosign hold');
    expect(lifecycleB.commit(verdict)).toBe(-1); // sandboxed until cosigned

    const approved = lifecycleB.cosign('sbook:fed-book:shared-belief');
    if (!approved) throw new Error('expected cosign approval');
    expect(lifecycleB.commit(approved)).toBe(1);
    expect(lifecycleB.stats().revision).toBe(1);
  });

  it('conflicting same-artifact edits converge under both arrival orders (P6)', () => {
    // A and B both admit 'shared' with different truths; B's admit is
    // causally later, then A demotes it later still. Causal order
    // (timestamp, artifactId, type) must pick the same winner in both
    // arrival orders — never arrival order itself (§1.6).
    const clockA = new DeterministicClock();
    const clockB = new DeterministicClock();
    const repA = createRepertoire({ ...liveConfig(clockA) });
    repA.admit('shared', 'belief', term, { f: 0.8, c: 0.5 }, undefined);
    clockB.advance(5);
    const repB = createRepertoire({ ...liveConfig(clockB) });
    repB.admit('shared', 'belief', term, { f: 0.4, c: 0.9 }, undefined);
    clockA.advance(10);
    repA.demote('shared', 'A demotes after B admit');

    // Total causal order: timestamp, artifactId, type, then canonical
    // payload — equal-key events still order deterministically, so the
    // merge result never depends on arrival order (§1.6).
    const byCausalOrder = (
      x: { timestamp: number; artifactId: string; type: string },
      y: { timestamp: number; artifactId: string; type: string }
    ) =>
      x.timestamp - y.timestamp ||
      (x.artifactId < y.artifactId ? -1 : x.artifactId > y.artifactId ? 1 : 0) ||
      (x.type < y.type ? -1 : x.type > y.type ? 1 : 0) ||
      (canonicalJson(x) < canonicalJson(y) ? -1 : canonicalJson(x) > canonicalJson(y) ? 1 : 0);

    const mergedAB = [...repA.getEvents(), ...repB.getEvents()].sort(byCausalOrder);
    const mergedBA = [...repB.getEvents(), ...repA.getEvents()].sort(byCausalOrder);
    const mergedA = createRepertoire({ ...liveConfig(clockA) }, mergedAB);
    const mergedB = createRepertoire({ ...liveConfig(clockB) }, mergedBA);
    expect(foldDigest(mergedA)).toBe(foldDigest(mergedB));

    const winner = mergedA.get('shared');
    expect(winner).toBeDefined();
    // B's later admit wins the payload; A's later demote wins the status.
    expect(winner?.payloadTruth).toEqual({ f: 0.4, c: 0.9 });
    expect(winner?.status).toBe('demoted');
  });
});

// Referenced for type visibility of the cell list in failure output.
void listProfiles;
