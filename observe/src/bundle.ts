import { accessSync, promises as fs, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'crypto';
import {
  assertBundleValid,
  BundleVerifier,
  type BundleVerifierOptions,
  type VerificationResult,
  verifyBundle,
} from './bundle-verifier.js';
import type { ObserveProgram } from './programs.js';
import type { CheckResult, Finding, Manifest, Mark, Verdict } from './schema.js';

export type { CheckResult, Finding, Manifest, Mark, Verdict };

/** Create SHA-256 hash of content. */
export function hashContent(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

/** Create short hash (16 chars) for frame deduplication. */
export function hashShort(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 16);
}

/** Base paths for observe data. */
export const Paths = {
  root: join(process.cwd(), 'generated'),
  cacheObservations: join(process.cwd(), '.cache', 'observations'),
  generatedObservations: join(process.cwd(), 'generated', 'observations'),
  fixturesObserve: join(process.cwd(), 'fixtures', 'observe'),
  generatedTours: join(process.cwd(), 'generated', 'tours'),
  repairTasks: join(process.cwd(), 'generated', 'repair-tasks'),
  scenarioProfiles: join(process.cwd(), 'src', 'tools', 'adapters', 'scenario-profiles.ts'),
} as const;

const BUNDLE_LOCATIONS = [
  Paths.cacheObservations,
  Paths.generatedObservations,
  Paths.fixturesObserve,
] as const;

/** Find a bundle directory by run ID. */
export function findBundle(runId: string): string | null {
  for (const location of BUNDLE_LOCATIONS) {
    const path = join(location, runId);
    try {
      accessSync(path);
      return path;
    } catch {}
  }
  return null;
}

const findIn = (base: string) => (name: string) => join(base, name);

export const findCacheBundle = findIn(Paths.cacheObservations);
export const findGeneratedBundle = findIn(Paths.generatedObservations);
export const findFixtureBundle = findIn(Paths.fixturesObserve);

/** Find all bundle directories matching a prefix. */
export function findBundles(prefix: string): string[] {
  const results: string[] = [];
  for (const location of BUNDLE_LOCATIONS) {
    try {
      for (const entry of readdirSync(location))
        if (entry.startsWith(prefix)) results.push(join(location, entry));
    } catch {}
  }
  return results;
}

async function readJSON<T>(bundleDir: string, filename: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(join(bundleDir, filename), 'utf-8'));
  } catch {
    return null;
  }
}

async function readJSONL<T>(bundleDir: string, filename: string): Promise<T[]> {
  try {
    return (await fs.readFile(join(bundleDir, filename), 'utf-8'))
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((l: string) => JSON.parse(l));
  } catch {
    return [];
  }
}

export interface BundleData {
  manifest: Manifest | null;
  verdict: Verdict | null;
  checks: CheckResult[];
  marks: Mark[];
  frames: Array<{ hash: string; timestamp: number; markId: string }>;
  events: Array<{ seq: number; ts: number; event: any }>;
  program: ObserveProgram | null;
}

/** Read all standard bundle files at once (no verification). */
export async function readBundle(bundleDir: string): Promise<BundleData> {
  const [manifest, verdict, checks, marks, frames, events] = await Promise.all([
    readJSON<Manifest>(bundleDir, 'manifest.json'),
    readJSON<Verdict>(bundleDir, 'verdict.json'),
    readJSON<CheckResult[]>(bundleDir, 'checks.json'),
    readJSONL<Mark>(bundleDir, 'marks.jsonl'),
    readJSON<Array<{ hash: string; timestamp: number; markId: string }>>(bundleDir, 'frames.json'),
    readJSONL<{ seq: number; ts: number; event: any }>(bundleDir, 'events.jsonl'),
  ]);

  return {
    manifest,
    verdict,
    checks: checks ?? [],
    marks: marks ?? [],
    frames: frames ?? [],
    events: events ?? [],
    program: (manifest?.program as ObserveProgram) ?? null,
  };
}

/**
 * Read bundle with full integrity verification.
 * Throws if bundle fails verification.
 */
export async function readBundleVerified(
  bundleDir: string,
  options?: BundleVerifierOptions
): Promise<BundleData> {
  await assertBundleValid(bundleDir, options);
  return readBundle(bundleDir);
}

/**
 * Read bundle with verification, returning verification result.
 */
export async function readBundleWithVerification(
  bundleDir: string,
  options?: BundleVerifierOptions
): Promise<{ data: BundleData; verification: VerificationResult }> {
  const verification = await verifyBundle(bundleDir, options);
  const data = await readBundle(bundleDir);
  return { data, verification };
}

/**
 * Stream events from a bundle without loading all into memory.
 * Useful for large bundles where events can be numerous.
 */
export async function* streamEvents(
  bundleDir: string
): AsyncGenerator<{ seq: number; ts: number; event: any }> {
  const { createReadStream } = await import('node:fs');
  const { createInterface } = await import('node:readline');
  const { join } = await import('node:path');

  const filePath = join(bundleDir, 'events.jsonl');
  const stream = createReadStream(filePath, { encoding: 'utf-8' });
  const rl = createInterface({ input: stream, crlfDelay: Infinity });

  try {
    for await (const line of rl) {
      if (line.trim()) {
        yield JSON.parse(line);
      }
    }
  } finally {
    stream.close();
  }
}

/**
 * Stream events with a filter predicate applied on-the-fly.
 * Avoids loading all events into memory.
 */
export async function* streamEventsFiltered(
  bundleDir: string,
  predicate: (event: { seq: number; ts: number; event: any }) => boolean
): AsyncGenerator<{ seq: number; ts: number; event: any }> {
  for await (const event of streamEvents(bundleDir)) {
    if (predicate(event)) yield event;
  }
}

/**
 * Count events matching a predicate without loading all into memory.
 */
export async function countEventsFiltered(
  bundleDir: string,
  predicate: (event: { seq: number; ts: number; event: any }) => boolean
): Promise<number> {
  let count = 0;
  for await (const _event of streamEventsFiltered(bundleDir, predicate)) {
    count++;
  }
  return count;
}

/**
 * Read bundle metadata (manifest, verdict, checks, marks, frames) without events.
 * Lightweight alternative to readBundle for checks that don't need events.
 */
export async function readBundleMetadata(bundleDir: string): Promise<Omit<BundleData, 'events'>> {
  const [manifest, verdict, checks, marks, frames] = await Promise.all([
    readJSON<Manifest>(bundleDir, 'manifest.json'),
    readJSON<Verdict>(bundleDir, 'verdict.json'),
    readJSON<CheckResult[]>(bundleDir, 'checks.json'),
    readJSONL<Mark>(bundleDir, 'marks.jsonl'),
    readJSON<Array<{ hash: string; timestamp: number; markId: string }>>(bundleDir, 'frames.json'),
  ]);

  return {
    manifest,
    verdict,
    checks: checks ?? [],
    marks: marks ?? [],
    frames: frames ?? [],
    program: (manifest?.program as ObserveProgram) ?? null,
  };
}

/** Write standard bundle files. */
export interface WriteBundleOptions {
  bundleDir: string;
  manifest?: Manifest;
  verdict?: Verdict;
  checks?: CheckResult[];
  marks?: Mark[];
  frames?: Array<{ hash: string; timestamp: number; markId: string }>;
  events?: Array<{ seq: number; ts: number; event: any }>;
}

export async function writeBundle(options: WriteBundleOptions): Promise<void> {
  await fs.mkdir(options.bundleDir, { recursive: true });
  const writers: Array<[string, string]> = [];
  if (options.manifest) {
    // Compute hash from sorted-keys stringification for deterministic verification
    const manifestForHash = { ...options.manifest };
    delete manifestForHash.contentHash;
    const manifestHashContent = JSON.stringify(
      manifestForHash,
      Object.keys(manifestForHash).sort()
    );
    options.manifest.contentHash = createHash('sha256').update(manifestHashContent).digest('hex');
    // Write with pretty formatting
    writers.push(['manifest.json', JSON.stringify(options.manifest, null, 2)]);
  }
  if (options.verdict) {
    const verdictForHash = { ...options.verdict };
    delete verdictForHash.contentHash;
    const verdictHashContent = JSON.stringify(verdictForHash, Object.keys(verdictForHash).sort());
    options.verdict.contentHash = createHash('sha256').update(verdictHashContent).digest('hex');
    writers.push(['verdict.json', JSON.stringify(options.verdict, null, 2)]);
  }
  if (options.checks) writers.push(['checks.json', JSON.stringify(options.checks, null, 2)]);
  if (options.marks)
    writers.push(['marks.jsonl', options.marks.map((m) => JSON.stringify(m)).join('\n') + '\n']);
  if (options.frames) writers.push(['frames.json', JSON.stringify(options.frames, null, 2)]);
  if (options.events)
    writers.push(['events.jsonl', options.events.map((e) => JSON.stringify(e)).join('\n') + '\n']);
  await Promise.all(
    writers.map(([name, content]) => fs.writeFile(join(options.bundleDir, name), content))
  );
}

/** Find the first mark that has a finding associated with it. */
export function findFirstDivergentMark(findings: Finding[], _marks: Mark[]): string | undefined {
  for (const finding of findings) if (finding.markId) return finding.markId;
  return undefined;
}

export interface WriteBundleFilesOptions {
  bundleDir: string;
  manifest: Manifest;
  verdict: Verdict;
  checks: CheckResult[];
  report?: string;
}

/** Write bundle files including report. Returns report path. */
export async function writeBundleFiles(options: WriteBundleFilesOptions): Promise<string> {
  const { bundleDir, manifest, verdict, checks, report } = options;
  const reportPath = join(bundleDir, 'report.md');

  // manifest.json and verdict.json already written by writeBundle with content hashes
  // Only write checks.json and report.md here
  await Promise.all([
    fs.writeFile(join(bundleDir, 'checks.json'), JSON.stringify(checks, null, 2)),
    fs.writeFile(reportPath, report ?? ''),
  ]);

  return reportPath;
}

/** Write just the manifest for ad-hoc recordings. */
export async function writeAdHocManifest(bundleDir: string, manifest: Manifest): Promise<void> {
  await fs.writeFile(join(bundleDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
}
