/**
 * .sbook v1 — the Book exchange format (TODO15 §1.6/§1.11, S2d step 6).
 *
 * A Book is a log-slice bundle: canonical-JSON `{format, manifest, entries,
 * hash}` where entries carry their terms as strings, provenance stamps, and
 * standing. The hash is sha256 over the canonical payload (manifest extras
 * included); parsing recomputes it and refuses on mismatch — tampered or
 * truncated bundles never enter an instance.
 *
 * Import is via proposals, never direct state writes: each entry becomes a
 * content proposal sourced `peer:<sourceInstanceId>`, so peer tiers apply
 * (sandboxed admission — review-tier peers hold for cosignature, §1.2).
 * Causal merge of event slices (§1.11) lands with the federation cell (S3.3).
 */
import { createHash } from 'crypto';
import { SenarsError } from '@senars/errors/senars-error';
import { canonicalJson } from '@senars/kernel/canonical-json';
import type { Stamp } from '@senars/kernel/types';
import type { TruthValue } from '@senars/kernel/truth';
import { termParser } from '@senars/terms';
import { PROPOSAL_SCHEMA_VERSION, type Proposal } from '@senars/schemas/proposal';
import { SbookSchema } from '@senars/schemas';
import type { CognitiveEvent } from '@senars/schemas/cognitive-events';
import { ProposalLifecycle, type AdmissionVerdict, type ProposalBoundary } from '@senars/proposal/lifecycle';
import { wireBookEntry, type Book, type BookEntry, type BookMetadata } from './book';
import { ARTIFACT_KINDS, type ArtifactKind } from './repertoire';

/** Wire format tag for .sbook v1. */
export const SBOOK_FORMAT = 'senars-book/1';

/** Manifest extras a sender stamps onto the wire (identity + causal position). */
export interface SbookManifestExtra {
  readonly sourceInstanceId?: string;
  readonly sourceManifestRef?: string;
  /** Sender's causal height at export (max stamp height over entries by default). */
  readonly createdHeight?: number;
}

interface WireBook {
  format: string;
  manifest: BookMetadata & { sourceInstanceId: string; createdHeight: number; sourceManifestRef?: string };
  entries: ReturnType<typeof wireBookEntry>[];
  logSlice?: CognitiveEvent[];
  hash: string;
}

const wireHash = (payload: Omit<WireBook, 'hash'>): string =>
  createHash('sha256').update(canonicalJson(payload)).digest('hex');

const maxStampHeight = (entries: readonly BookEntry[]): number =>
  entries.reduce(
    (max, entry) => entry.stamps?.reduce((m, s) => Math.max(m, s.height), max) ?? max,
    0
  );

/** Serialize a Book to canonical .sbook v1 JSON text. */
export function serializeBook(book: Book, extra: SbookManifestExtra = {}): string {
  const manifest: WireBook['manifest'] = {
    ...book.metadata,
    hash: '',
    sourceInstanceId: extra.sourceInstanceId ?? 'local',
    createdHeight: extra.createdHeight ?? maxStampHeight(book.entries),
    sourceManifestRef: extra.sourceManifestRef,
  };
  const payload: Omit<WireBook, 'hash'> = {
    format: SBOOK_FORMAT,
    manifest,
    entries: book.entries.map(wireBookEntry),
    ...(book.logSlice ? { logSlice: book.logSlice } : {}),
  };
  const hash = wireHash(payload);
  const wire: WireBook = { ...payload, manifest: { ...manifest, hash }, hash };
  return canonicalJson(wire);
}

/** Parse and verify .sbook v1 text. Throws on malformed input or hash mismatch. */
export function parseSbook(text: string): Book {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SenarsError('.sbook: not valid JSON', 'PARSE_ERROR');
  }
  const wire = raw as WireBook;
  if (wire?.format !== SBOOK_FORMAT) {
    throw new SenarsError(`.sbook: unsupported format '${String(wire?.format)}'`, 'PARSE_ERROR');
  }
  const schemaCheck = SbookSchema.safeParse(wire);
  if (!schemaCheck.success) {
    const issue = schemaCheck.error.issues[0];
    throw new SenarsError(
      `.sbook: schema violation at ${issue?.path.join('.') ?? '?'} — ${issue?.message ?? 'invalid'}`,
      'PARSE_ERROR'
    );
  }
  const { hash, ...payload } = wire;
  if (wireHash({ ...payload, manifest: { ...payload.manifest, hash: '' } }) !== hash) {
    throw new SenarsError('.sbook: hash mismatch — bundle modified or truncated', 'VALIDATION_ERROR', {
      format: wire.format,
    });
  }
  const entries: BookEntry[] = wire.entries.map((entry) => {
    const kind = entry.kind as ArtifactKind;
    if (!(ARTIFACT_KINDS as readonly string[]).includes(kind)) {
      throw new SenarsError(`.sbook: unknown artifact kind '${String(entry.kind)}'`, 'VALIDATION_ERROR', {
        artifactId: String(entry.artifactId),
      });
    }
    return {
      artifactId: entry.artifactId as string,
      kind,
      // Parser yields the public Term; Book entries carry the kernel-terms twin (§0: barrels unmerged).
      term: termParser.parse(entry.term as string) as unknown as BookEntry['term'],
      truth: entry.truth as TruthValue,
      standing: entry.standing as TruthValue | undefined,
      stamps: entry.stamps as Stamp[] | undefined,
      status: entry.status as BookEntry['status'],
      includedAt: entry.includedAt as number,
      tags: entry.tags as string[],
    };
  });
  const { sourceInstanceId: _src, createdHeight: _height, sourceManifestRef: _ref, ...metadata } = wire.manifest;
  void _src;
  void _height;
  void _ref;
  return { metadata: { ...metadata, hash }, entries, ...(wire.logSlice ? { logSlice: wire.logSlice } : {}) };
}

/** Mutation class an imported entry declares (kinds without a class row stay undeclared). */
const IMPORT_CLASS: Partial<Record<ArtifactKind, { mutationClass: string; writes: string[] }>> = {
  belief: { mutationClass: 'belief', writes: ['truth-frequency', 'truth-confidence'] },
  rule: { mutationClass: 'rule', writes: ['rule-table'] },
};

/**
 * Propose a Book's entries into a lifecycle as peer-sourced content proposals
 * and drain them through `admit`. Returns the verdicts — callers commit the
 * admitted ones (review-tier peers return `pendingCosign` and are held).
 */
export function proposeBookImport(
  book: Book,
  lifecycle: ProposalLifecycle,
  boundary: ProposalBoundary,
  sourceInstanceId = 'local'
): AdmissionVerdict[] {
  const baseRevision = lifecycle.stats().revision;
  for (const entry of book.entries) {
    const declared = IMPORT_CLASS[entry.kind];
    const proposal: Proposal = {
      proposalId: `sbook:${book.metadata.id}:${entry.artifactId}`,
      schemaVersion: PROPOSAL_SCHEMA_VERSION,
      baseRevision,
      cyclesPerProposal: 1,
      issuedAtCycle: 0,
      kind: 'content',
      references: [],
      source: `peer:${sourceInstanceId}`,
      stampRefs: entry.stamps?.map((s) => s.id),
      ...(declared
        ? { mutationClass: declared.mutationClass, effects: { writes: declared.writes, egress: [] } }
        : {}),
      payload: {
        taskType: 'belief',
        term: entry.term.toString(),
        truth: { frequency: entry.truth.f, confidence: entry.truth.c },
      },
    } as Proposal;
    lifecycle.submit(proposal);
  }
  return lifecycle.admit(boundary);
}
