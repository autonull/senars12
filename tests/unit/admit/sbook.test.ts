import { describe, expect, it } from 'vitest';
import { createRepertoire } from '@senars/admit/repertoire';
import { BookBuilder, createBookLibrary } from '@senars/admit/book';
import { parseSbook, proposeBookImport, serializeBook } from '@senars/admit/sbook';
import { ProposalLifecycle } from '@senars/proposal/lifecycle';
import { createDerivedStamp, createRootStamp } from '@senars/kernel/stamp';
import { termParser } from '@senars/terms';
import { mintCognitiveEvent } from '@senars/schemas/cognitive-events';

/**
 * .sbook v1 (TODO15 §1.6/§1.11, S2d step 6): canonical-JSON serialization with
 * sha256 integrity, term/stamp/standing carriage, and import-via-proposals
 * (peer entries land in the judge — review tiers hold for cosignature).
 */
const term = termParser.parse('(cat --> animal)');
const truth = { f: 0.8, c: 0.5 };

const bookWithStamp = () => {
  const stamp = createDerivedStamp(
    [createRootStamp({ evidenceRefs: [{ kind: 'PRIMARY', originId: 'obs-1' }] })],
    'derive-1'
  );
  const repertoire = createRepertoire();
  const artifact = repertoire.admit('b1', 'belief', term, truth, stamp);
  const book = new BookBuilder()
    .setMetadata({ id: 'book-1', title: 'Test Book', author: 'tester' })
    .addArtifact(artifact)
    .build();
  return { book, stamp };
};

describe('.sbook v1 round-trip', () => {
  it('serializes canonically and parses back with entries intact', () => {
    const { book, stamp } = bookWithStamp();
    const text = serializeBook(book, { sourceInstanceId: 'inst-a' });
    expect(serializeBook(book, { sourceInstanceId: 'inst-a' })).toBe(text); // stable

    const parsed = parseSbook(text);
    expect(parsed.metadata.title).toBe('Test Book');
    expect(parsed.entries).toHaveLength(1);
    const [entry] = parsed.entries;
    expect(entry?.artifactId).toBe('b1');
    expect(entry?.term.toString()).toBe(term.toString());
    expect(entry?.truth).toEqual(truth);
    expect(entry?.standing).toEqual(truth); // belief identity standing carried
    expect(entry?.stamps?.[0]?.id).toBe(stamp.id);

    const wire = JSON.parse(text) as { manifest: { createdHeight: number } };
    expect(wire.manifest.createdHeight).toBe(1); // derived stamp height
  });

  it('refuses tampered or truncated bundles', () => {
    const { book } = bookWithStamp();
    const text = serializeBook(book);
    const tampered = text.replace('Test Book', 'Forged Book');
    expect(() => parseSbook(tampered)).toThrow(/hash mismatch/);
    expect(() => parseSbook(text.slice(0, 40))).toThrow();
    expect(() => parseSbook('{"format":"other/9"}')).toThrow(/unsupported format/);
  });

  it('refuses schema violations before the hash check (genome wire schema)', () => {
    const { book } = bookWithStamp();
    const wire = JSON.parse(serializeBook(book)) as { entries: { kind: string }[] };
    wire.entries[0]!.kind = 'bogus-kind';
    expect(() => parseSbook(JSON.stringify(wire))).toThrow(/schema violation/);
  });

  it('carries a logSlice through serialize/parse when present', () => {
    const { book } = bookWithStamp();
    const event = mintCognitiveEvent('proposal.admitted', {
      engine: 'proposer',
      payload: { proposalId: 'p-1', kind: 'content', schemaVersion: 1, baseRevision: 0, resultingRevision: 1 },
    });
    const withSlice = { ...book, logSlice: [event] };
    const parsed = parseSbook(serializeBook(withSlice, { sourceInstanceId: 'inst-a' }));
    expect(parsed.logSlice).toHaveLength(1);
    expect(parsed.logSlice?.[0]?.id).toBe(event.id);
    expect(parsed.logSlice?.[0]?.type).toBe('proposal.admitted');
  });

  it('builder hash and library verification agree', () => {
    const { book } = bookWithStamp();
    const library = createBookLibrary();
    library.addBook(book);
    expect(library.verifyBook('book-1')).toEqual({ valid: true, errors: [] });
  });
});

describe('.sbook import-via-proposals', () => {
  it('holds peer belief entries pending cosignature (sandboxed admission)', () => {
    const { book } = bookWithStamp();
    const lifecycle = new ProposalLifecycle();
    const verdicts = proposeBookImport(book, lifecycle, { resolves: () => true }, 'inst-a');
    expect(verdicts).toHaveLength(1);
    const [verdict] = verdicts;
    expect(verdict?.admitted).toBe(true);
    if (!verdict || !('pendingCosign' in verdict)) throw new Error('expected pendingCosign');
    expect(lifecycle.commit(verdict)).toBe(-1); // held — never committed directly
    expect(lifecycle.stats().cosignPending).toBe(1);
  });

  it('admits undeclared-kind entries through the normal judge path', () => {
    const repertoire = createRepertoire();
    const skill = repertoire.admit('s1', 'skill', term, truth, undefined);
    const book = new BookBuilder().setMetadata({ id: 'book-2' }).addArtifact(skill).build();
    const lifecycle = new ProposalLifecycle();
    const verdicts = proposeBookImport(book, lifecycle, { resolves: () => true }, 'inst-a');
    const [verdict] = verdicts;
    expect(verdict?.admitted).toBe(true);
    if (!verdict || 'pendingCosign' in verdict) throw new Error('expected plain admission');
    expect(lifecycle.commit(verdict)).toBe(1);
  });
});
