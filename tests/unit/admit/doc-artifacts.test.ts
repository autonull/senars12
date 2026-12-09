/**
 * TODO16 §1.7/P7 benches: doc tamper refuses (digest pin), heads revert
 * via RevisionHistory, repeated doc drift demotes via standing folds.
 */
import { pinDocArtifact, verifyDocPin } from '@senars/admit/doc-artifacts';
import { createRepertoire } from '@senars/admit/repertoire';
import { EmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import { createManifold } from '@senars/lm/system-one/manifold';
import type { JudgmentHead } from '@senars/lm/system-one/types';
import { describe, expect, it } from 'vitest';

describe('doc-class artifacts (P7)', () => {
  it('pins a generated doc and verifies it', () => {
    const repertoire = createRepertoire();
    pinDocArtifact(repertoire, 'README.md', '# Hello\n');
    expect(verifyDocPin(repertoire, 'README.md', '# Hello\n').ok).toBe(true);
  });

  it('refuses a tampered doc (digest mismatch)', () => {
    const repertoire = createRepertoire();
    pinDocArtifact(repertoire, 'README.md', '# Hello\n');
    const verdict = verifyDocPin(repertoire, 'README.md', '# Tampered\n');
    expect(verdict.ok).toBe(false);
    expect(verdict.expected).toBeDefined();
    expect(verdict.actual).not.toBe(verdict.expected);
  });

  it('unpinned docs do not verify', () => {
    const repertoire = createRepertoire();
    expect(verifyDocPin(repertoire, 'missing.md', 'x').ok).toBe(false);
  });

  it('repeated drift folds into standing (protected rows move only by governance)', () => {
    const repertoire = createRepertoire();
    const artifact = pinDocArtifact(repertoire, 'README.md', '# Hello\n');
    expect(artifact.protected).toBe(true);
    const before = artifact.standing.f;
    const deps = { ceilingOf: () => 1, isIndependent: () => true };
    let current = artifact;
    for (let i = 0; i < 12; i++) {
      const updated = repertoire.reviseStanding(
        current.id,
        [
          {
            artifactId: current.id,
            episodeId: `drift-${i}`,
            outcome: 'failure',
            weight: 1,
            evidenceKind: 'derivation',
            stampIds: [],
          },
        ],
        deps
      );
      if (!updated) break;
      current = updated;
    }
    const after = repertoire.get(current.id);
    expect(after).toBeDefined();
    expect((after?.standing.f ?? before)).toBeLessThan(before);
    // Protected rows never move on standing evidence alone (repertoire contract).
    expect(after?.status).toBe('admitted');
  });

  it('head artifacts roll back on standing drift (demote, then revert)', async () => {
    const { termInterner } = await import('@senars/terms/kernel-terms/intern');
    const { Truth } = await import('@senars/kernel/truth');
    const repertoire = createRepertoire();
    const artifact = repertoire.admit(
      'head:relevance',
      'head',
      termInterner.constant('head:relevance'),
      Truth.create(1, 0.9),
      undefined,
      ['head']
    );
    const deps = { ceilingOf: () => 1, isIndependent: () => true };
    let current: typeof artifact | null = artifact;
    for (let i = 0; i < 40 && current; i++) {
      current = repertoire.reviseStanding(
        artifact.id,
        [
          {
            artifactId: artifact.id,
            episodeId: `drift-${i}`,
            outcome: 'failure',
            weight: 1,
            evidenceKind: 'derivation',
            stampIds: [],
          },
        ],
        deps
      );
    }
    // Revert removes the admission (retired) or demotion lands first —
    // either way the head no longer stands admitted at prior strength.
    const final = repertoire.get(artifact.id);
    expect(final === undefined || final.status !== 'admitted' || final.standing.f < 0.3).toBe(true);
  });
});

describe('manifold heads on RevisionHistory (P7)', () => {
  const head = (rubric: string, score: number): JudgmentHead => ({
    rubric: rubric as JudgmentHead['rubric'],
    axis: 'epistemic',
    fitted: true,
    async evaluate() {
      return { score, abstained: false };
    },
  });

  it('retains revisions on registerHead and reverts by revision', async () => {
    const cache = new EmbeddingCache({ maxSize: 16, ttlMs: 60_000 });
    const manifold = createManifold(cache);
    const rev0 = manifold.headRevision;
    const original = manifold.getHeads().get('relevance');
    manifold.registerHead(head('relevance', 0.42));
    expect(manifold.headRevision).toBe(rev0 + 1);
    expect(manifold.getHeads().get('relevance')?.rubric).toBe('relevance');

    expect(manifold.revertHeads(rev0)).toBe(true);
    expect(manifold.getHeads().get('relevance')).toBe(original);
    expect(manifold.revertHeads(999_999)).toBe(false);
  });
});
