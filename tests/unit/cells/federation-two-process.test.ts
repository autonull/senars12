/**
 * TODO16 §1.6/P6 — two-process coprocessor federation exchange.
 *
 * Process A admits artifacts and exports a `.sbook`; process B (a
 * separate OS process, no shared memory) parses the bundle, imports via
 * peer-sandboxed proposals (`peer:<sourceInstanceId>` provenance), is
 * held for cosignature, then commits after cosign. The exchange is the
 * federation cell across a process boundary — the same machinery the
 * in-process S3.3 cell proves, now with real process isolation.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../../..');

const EXPORTER = `
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRepertoire } from '@senars/admit/repertoire';
import { BookBuilder } from '@senars/admit/book';
import { serializeBook } from '@senars/admit/sbook';
import { canonicalJson } from '@senars/kernel/canonical-json';
import { DeterministicClock } from '@senars/kernel/env';
import { termParser } from '@senars/terms';

const clock = new DeterministicClock();
const rep = createRepertoire({
  maxPerKind: {}, demoteThreshold: 0.3, retireThreshold: 100,
  quarantineOnContradiction: true, rollbackEnabled: true, clock,
});
const term = termParser.parse('(cat --> animal)') as never;
const shared = rep.admit('shared-belief', 'belief', term, { f: 0.8, c: 0.5 }, undefined);
rep.admit('shared-rule', 'rule', term, { f: 0.7, c: 0.4 }, undefined);
const book = new BookBuilder()
  .setMetadata({ id: 'coproc-book', title: 'Coprocessor export' })
  .addArtifact(shared)
  .build();
writeFileSync(process.argv[2], serializeBook(book, { sourceInstanceId: 'proc-a' }));
const digest = createHash('sha256')
  .update(canonicalJson(rep.getAll().map((a) => ({ id: a.id, kind: a.kind, status: a.status, payloadTruth: a.payloadTruth }))))
  .digest('hex');
console.log(JSON.stringify({ digest, artifacts: rep.getAll().map((a) => a.id) }));
`;

const IMPORTER = `
import { readFileSync, writeFileSync } from 'node:fs';
import { parseSbook, proposeBookImport } from '@senars/admit/sbook';
import { ProposalLifecycle } from '@senars/proposal/lifecycle';

const parsed = parseSbook(readFileSync(process.argv[2], 'utf8'));
const lifecycle = new ProposalLifecycle();
const verdicts = proposeBookImport(parsed, lifecycle, { resolves: () => true }, 'proc-a');
const held = verdicts.filter((v) => 'pendingCosign' in v).length;
const earlyCommit = verdicts.map((v) => lifecycle.commit(v));
const approved = verdicts.map((v) => ('pendingCosign' in v ? lifecycle.cosign(v.proposal.proposalId) : v));
const finalCommits = approved.map((v) => (v ? lifecycle.commit(v) : -2));
writeFileSync(process.argv[3], JSON.stringify({ held, earlyCommit, finalCommits, revision: lifecycle.stats().revision }));
console.log('importer done');
`;

describe('two-process .sbook exchange (P6)', () => {
  it('A exports, B imports peer-sandboxed, cosigns, commits — across processes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'senars-fed-'));
    const exporter = join(dir, 'export.ts');
    const importer = join(dir, 'import.ts');
    const bundle = join(dir, 'book.sbook');
    const report = join(dir, 'report.json');
    writeFileSync(exporter, EXPORTER);
    writeFileSync(importer, IMPORTER);

    const bundlePath = bundle;
    const a2 = spawnSync('pnpm', ['exec', 'tsx', '--tsconfig', 'tsconfig.root.json', exporter, bundlePath], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 180_000,
    });
    expect(a2.status, a2.stderr).toBe(0);

    const b = spawnSync('pnpm', ['exec', 'tsx', '--tsconfig', 'tsconfig.root.json', importer, bundlePath, report], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 180_000,
    });
    expect(b.status, b.stderr).toBe(0);

    const result = JSON.parse(readFileSync(report, 'utf8')) as {
      held: number;
      earlyCommit: number[];
      finalCommits: number[];
      revision: number;
    };
    expect(result.held).toBe(1);
    expect(result.earlyCommit).toEqual([-1]); // sandboxed until cosigned
    expect(result.finalCommits).toEqual([1]);
    expect(result.revision).toBe(1);
    // Two sequential 180s spawnSync drives + margin (S64 audit; was 300s).
  }, 420_000);
});
