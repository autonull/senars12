/**
 * Doc-class artifacts (TODO16 §1.7/P7, C62) — generated docs pinned as
 * `doc` repertoire artifacts by content digest. The admit event carries
 * `{path, digest}` (replayable fold input); verification recomputes the
 * digest over current content — a mismatch is tamper/drift evidence the
 * caller folds into standing via `reviseStanding` (repeated drift
 * demotes, then reverts). This complements the `docs:drift` gate: the
 * gate refuses the build, the pin makes drift standing-shaped evidence
 * inside the admission system itself.
 */
import { createHash } from 'node:crypto';
import { Truth } from '@senars/kernel/truth';
import { termInterner } from '@senars/terms/kernel-terms/intern';
import type { Artifact, Repertoire } from './repertoire';

export const docDigest = (content: string): string =>
  createHash('sha256').update(content).digest('hex');

export const docArtifactId = (path: string): string => `doc:${path}`;

interface DocOverlay {
  readonly path: string;
  readonly digest: string;
}

const pinnedDigest = (repertoire: Repertoire, path: string): string | undefined => {
  const artifact = repertoire.get(docArtifactId(path));
  const admit = artifact?.events.find((e) => e.type === 'admit');
  const overlay = admit?.metadata?.overlay as DocOverlay | undefined;
  return overlay?.digest;
};

/** Pin (admit) a generated doc by digest. Re-pinning an unchanged doc is a no-op read. */
export const pinDocArtifact = (
  repertoire: Repertoire,
  path: string,
  content: string,
  actor = 'governance-runner'
): Artifact => {
  const existing = repertoire.get(docArtifactId(path));
  if (existing) return existing;
  return repertoire.admit(
    docArtifactId(path),
    'doc',
    termInterner.constant(`doc:${path}`),
    Truth.create(1, 0.9),
    undefined,
    ['doc', path],
    [],
    actor,
    { path, digest: docDigest(content) }
  );
};

/** Verify current content against the pin. `expected` is undefined when unpinned. */
export const verifyDocPin = (
  repertoire: Repertoire,
  path: string,
  content: string
): { readonly ok: boolean; readonly expected?: string; readonly actual: string } => {
  const expected = pinnedDigest(repertoire, path);
  const actual = docDigest(content);
  return { ok: expected !== undefined && expected === actual, expected, actual };
};
