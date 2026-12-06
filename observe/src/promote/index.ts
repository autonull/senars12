import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { findBundle, Paths, readBundle } from '../bundle.js';
import { getLogger } from '../logger.js';
import type { ObserveProgram } from '../programs.js';
import type { Manifest, Verdict } from '../schema.js';
import { generateId } from '../schema.js';
import { findClearedSignatures } from './cleared-signatures.js';
import { findFixedVerdict } from './fixed-verdict.js';
import { registerRegressionFixture } from './fixture-registration.js';
import { generateHardeningSuggestion } from './hardening-suggestion.js';

const logger = getLogger('ObservePromote');

export interface PromoteResult {
  fixturePath: string;
  profileName: string;
  hardeningSuggestion?: string;
}

export interface BatchPromoteOptions {
  runIds: string[];
  onProgress?: (completed: number, total: number, result: PromoteResult) => void;
}

export interface BatchPromoteResult {
  results: PromoteResult[];
  summary: { total: number; succeeded: number; failed: number; totalClearedSignatures: number };
}

export async function promoteRun(runId: string): Promise<PromoteResult> {
  const bundleDir = findBundle(runId);
  if (!bundleDir) throw new Error(`Bundle not found: ${runId}`);

  const data = await readBundle(bundleDir);
  const manifest = data.manifest!;
  const verdict = data.verdict!;
  const fixedVerdict = await findFixedVerdict(runId);

  const program = manifest.program as ObserveProgram;
  const clearedSignatures = findClearedSignatures(verdict, fixedVerdict);

  const fixtureId = generateId();
  const profileName = `${program.name}_${fixtureId}`;
  const fixtureDir = join(Paths.fixturesObserve, profileName);
  await fs.mkdir(fixtureDir, { recursive: true });

  const fixtureProgram: ObserveProgram = {
    ...program,
    metadata: {
      ...(program.metadata ?? { seed: '', generated_at: '', profile: 'regression' }),
      profile: 'regression',
    },
  };

  const fixtureManifest = {
    ...manifest,
    runId: fixtureId,
    originalRunId: runId,
    fixedRunId: fixedVerdict?.runId,
    clearedSignatures,
    promotedAt: new Date().toISOString(),
  };

  await Promise.all([
    fs.writeFile(join(fixtureDir, 'program.json'), JSON.stringify(fixtureProgram, null, 2)),
    fs.writeFile(join(fixtureDir, 'manifest.json'), JSON.stringify(fixtureManifest, null, 2)),
    fs.writeFile(join(fixtureDir, 'verdict.json'), JSON.stringify(verdict, null, 2)),
    fixedVerdict
      ? fs.writeFile(join(fixtureDir, 'fixed-verdict.json'), JSON.stringify(fixedVerdict, null, 2))
      : Promise.resolve(),
  ]);

  const hardeningSuggestion = generateHardeningSuggestion(verdict, program);
  if (hardeningSuggestion) {
    await fs.writeFile(join(fixtureDir, 'hardening-suggestion.md'), hardeningSuggestion);
  }

  await registerRegressionFixture(profileName, fixtureManifest);

  logger.info('Run promoted to fixture', {
    runId,
    profileName,
    fixtureDir,
    clearedSignatures: clearedSignatures.length,
  });

  return { fixturePath: fixtureDir, profileName, hardeningSuggestion };
}

export async function promoteRunBatch(options: BatchPromoteOptions): Promise<BatchPromoteResult> {
  const { runIds, onProgress } = options;
  const results: PromoteResult[] = [];
  let succeeded = 0;
  let failed = 0;
  let totalClearedSignatures = 0;

  for (let i = 0; i < runIds.length; i++) {
    const runId = runIds[i]!;
    let result: PromoteResult;
    try {
      result = await promoteRun(runId);
      succeeded++;
      totalClearedSignatures += result.hardeningSuggestion ? 1 : 0;
    } catch (error) {
      logger.error(
        `Failed to promote ${runId}`,
        error instanceof Error ? error : new Error(String(error))
      );
      failed++;
      result = { fixturePath: '', profileName: '', hardeningSuggestion: String(error) };
    }
    results.push(result);
    onProgress?.(i + 1, runIds.length, result);
  }

  return { results, summary: { total: runIds.length, succeeded, failed, totalClearedSignatures } };
}

export * from './cleared-signatures.js';
export * from './fixed-verdict.js';
export * from './fixture-registration.js';
export * from './hardening-suggestion.js';
