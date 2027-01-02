#!/usr/bin/env tsx
/**
 * Bundle-size report over `ui/bundle-report.html` (emitted by `pnpm ui-build`).
 * Disabled as a build gate: reports sizes non-blockingly. Pass `--enforce` to
 * fail when a cap in `ui/bundle-budget.json` is exceeded.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Part {
  renderedLength: number;
  gzipLength: number;
  brotliLength: number;
}
interface Meta {
  moduleParts?: Record<string, string>;
}
interface ReportData {
  nodeParts: Record<string, Part>;
  nodeMetas: Record<string, Meta>;
}

export interface ChunkSize {
  name: string;
  raw: number;
  gzip: number;
  brotli: number;
}

export interface BundleBudget {
  totalGzipBytes: number;
  maxChunkGzipBytes: number;
  maxChunkRawBytes: number;
  maxChunks: number;
}

const KiB = 1024;
const root = join(import.meta.dirname, '..');
const reportPath = join(root, 'bundle-report.html');
const budgetPath = join(root, 'bundle-budget.json');

export function readBundleChunks(html: string): ChunkSize[] {
  const line = html.split('\n').find((l) => l.trimStart().startsWith('const data = '));
  if (!line) throw new Error('bundle-report.html has no visualizer data payload');
  const data = JSON.parse(
    line.trim().slice('const data = '.length).replace(/;$/, '')
  ) as ReportData;
  const chunks = new Map<string, ChunkSize>();
  for (const meta of Object.values(data.nodeMetas)) {
    for (const [name, uid] of Object.entries(meta.moduleParts ?? {})) {
      const part = data.nodeParts[uid];
      if (!part) continue;
      const key = name.replace(/-[A-Za-z0-9_-]{8}\.(js|css)$/, '.$1');
      const cur = chunks.get(key) ?? { name: key, raw: 0, gzip: 0, brotli: 0 };
      cur.raw += part.renderedLength;
      cur.gzip += part.gzipLength;
      cur.brotli += part.brotliLength;
      chunks.set(key, cur);
    }
  }
  return [...chunks.values()].sort((a, b) => b.gzip - a.gzip);
}

const ceilKiB = (bytes: number, margin = 1.1) => Math.ceil((bytes * margin) / KiB) * KiB;

const chunks = readBundleChunks(readFileSync(reportPath, 'utf8'));
const totalGzip = chunks.reduce((sum, c) => sum + c.gzip, 0);
const update = process.argv.includes('--update');
const measured: BundleBudget = {
  totalGzipBytes: ceilKiB(totalGzip, 1.02),
  maxChunkGzipBytes: ceilKiB(Math.max(...chunks.map((c) => c.gzip)), 1.05),
  maxChunkRawBytes: ceilKiB(Math.max(...chunks.map((c) => c.raw)), 1.05),
  maxChunks: chunks.length + 4,
};

if (update) {
  writeFileSync(budgetPath, `${JSON.stringify(measured, null, 2)}\n`);
  console.log(`bundle:budget updated — ${chunks.length} chunks, ${(totalGzip / KiB).toFixed(1)} KiB gzip`);
} else {
  const budget = JSON.parse(readFileSync(budgetPath, 'utf8')) as BundleBudget;
  const failures: string[] = [];
  if (totalGzip > budget.totalGzipBytes)
    failures.push(`total gzip ${totalGzip} > ${budget.totalGzipBytes}`);
  if (chunks.length > budget.maxChunks)
    failures.push(`chunk count ${chunks.length} > ${budget.maxChunks}`);
  for (const c of chunks) {
    if (c.gzip > budget.maxChunkGzipBytes)
      failures.push(`${c.name} gzip ${c.gzip} > ${budget.maxChunkGzipBytes}`);
    if (c.raw > budget.maxChunkRawBytes)
      failures.push(`${c.name} raw ${c.raw} > ${budget.maxChunkRawBytes}`);
  }
  if (failures.length) {
    if (process.argv.includes('--enforce')) {
      console.error('bundle:budget FAILED — raise caps deliberately in ui/bundle-budget.json:');
      for (const f of failures) console.error(`  ${f}`);
      process.exit(1);
    }
    console.warn(`bundle:budget report (non-blocking) — ${failures.join('; ')}`);
  } else {
    console.log(
      `bundle:budget ok — ${chunks.length}/${budget.maxChunks} chunks, ` +
        `${(totalGzip / KiB).toFixed(1)}/${(budget.totalGzipBytes / KiB).toFixed(1)} KiB gzip, ` +
        `largest ${chunks[0]?.name ?? 'none'} ${((chunks[0]?.gzip ?? 0) / KiB).toFixed(1)} KiB`
    );
  }
}
