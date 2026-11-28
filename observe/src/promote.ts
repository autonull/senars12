import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import { governanceArtifactRegistry } from '@senars/governance/artifacts';
import { hashContent } from './bundle.js';
import { generateId } from './schema.js';
import { Paths } from './bundle.js';
import type { Manifest, Verdict, Finding } from './schema.js';
import type { ObserveProgram } from './programs.js';
import { findBundle, readBundle } from './bundle.js';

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
  summary: {
    total: number;
    succeeded: number;
    failed: number;
    totalClearedSignatures: number;
  };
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
    metadata: { ...(program.metadata ?? { seed: '', generated_at: '', profile: 'regression' }), profile: 'regression' },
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
    fixedVerdict ? fs.writeFile(join(fixtureDir, 'fixed-verdict.json'), JSON.stringify(fixedVerdict, null, 2)) : Promise.resolve(),
  ]);

  const hardeningSuggestion = generateHardeningSuggestion(verdict, program);
  if (hardeningSuggestion) {
    await fs.writeFile(join(fixtureDir, 'hardening-suggestion.md'), hardeningSuggestion);
  }

  await registerRegressionFixture(profileName, fixtureManifest);

  logger.info('Run promoted to fixture', { runId, profileName, fixtureDir, clearedSignatures: clearedSignatures.length });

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
      logger.error(`Failed to promote ${runId}`, error instanceof Error ? error : new Error(String(error)));
      failed++;
      result = { fixturePath: '', profileName: '', hardeningSuggestion: String(error) };
    }
    results.push(result);
    onProgress?.(i + 1, runIds.length, result);
  }

  return {
    results,
    summary: { total: runIds.length, succeeded, failed, totalClearedSignatures },
  };
}

async function findFixedVerdict(originalRunId: string): Promise<Verdict | null> {
  const observationsDir = Paths.cacheObservations;
  try {
    const entries = await fs.readdir(observationsDir);
    for (const entry of entries) {
      if (!entry.startsWith('verify_')) continue;
      const verifyDir = join(observationsDir, entry);
      const verificationPath = join(verifyDir, 'verification.json');
      try {
        const verification = JSON.parse(await fs.readFile(verificationPath, 'utf-8'));
        if (verification.criteria?.resolve) {
          const baselineRunId = Object.keys(verification.criteria.resolve).find((k) => k.includes(originalRunId));
          if (baselineRunId) {
            return JSON.parse(await fs.readFile(join(verifyDir, 'verdict.json'), 'utf-8'));
          }
        }
      } catch {
        continue;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function findClearedSignatures(originalVerdict: Verdict, fixedVerdict: Verdict | null): string[] {
  if (!fixedVerdict) return [];
  const originalSigs = new Set(originalVerdict.findings.map((f) => f.signature));
  const fixedSigs = new Set(fixedVerdict.findings.map((f) => f.signature));
  return [...originalSigs].filter((sig) => !fixedSigs.has(sig));
}

function generateHardeningSuggestion(verdict: Verdict, program: ObserveProgram): string | undefined {
  const lmFindings = verdict.findings.filter((f) => f.severity !== 'info' && !f.expectationId);
  if (lmFindings.length === 0) return undefined;

  const lines: string[] = [
    '# Hardening Suggestion',
    '',
    'The following findings were detected by LM review and could be hardened into deterministic checks:',
    '',
  ];

  const suggestionMap: Record<string, string[]> = {
    loop: [
      'Add a stall check in `checks.ts` that detects repeated event patterns:',
      '```typescript',
      '// In runStallChecks:',
      'const loopDetected = detectEventLoop(events, {',
      '  maxRepetitions: 3,',
      '  windowSize: 50,',
      '});',
      '```',
    ],
    'broken-ui': [
      'Add a frozen UI check in `checks.ts` (already exists as runUIChecks):',
      '```typescript',
      '// In runUIChecks:',
      'const frozen = maxIdenticalConsecutiveFrames >= 6;',
      '```',
    ],
    'narration-divergence': [
      'Add a narrative consistency check comparing event log to narrator output:',
      '```typescript',
      '// In runChecks:',
      'const narrationDivergence = compareNarrativeToEvents(narrative, events);',
      '```',
    ],
    'wrong-output': [
      'Add a literal check for specific problematic outputs:',
      '```typescript',
      '// In runLiteralChecks:',
      'const hasProblematicOutput = events.some(e =>',
      '  JSON.stringify(e).includes("specific_pattern")',
      ');',
      '```',
    ],
  };

  for (const finding of lmFindings) {
    lines.push(`## ${finding.kind} (${finding.severity})`, '');
    lines.push(`**Claim:** ${finding.claim}`, '');
    lines.push(`**Signature:** \`${finding.signature}\``, '');
    if (finding.repairHint) lines.push(`**Repair Hint:** ${finding.repairHint}`, '');
    lines.push('### Suggested Check', '', ...(suggestionMap[finding.kind] ?? ['Add a custom validator in `checks.ts` that checks for this specific condition.']), '');
  }

  lines.push('---', 'Apply as a separate human-reviewed change per Rule 5 (grader immutability).');

  return lines.join('\n');
}

const REGRESSION_FIXTURE_KIND = 'regression-fixture' as const;

async function registerRegressionFixture(profileName: string, fixtureManifest: any): Promise<void> {
  const artifact = {
    artifactId: `regression-fixture-${profileName}`,
    kind: REGRESSION_FIXTURE_KIND,
    content: { profileName, fixtureManifest, registeredAt: new Date().toISOString() },
    version: 1,
    createdAt: Date.now(),
    createdBy: 'observe-promote' as const,
    immutableByAgent: true,
    contentHash: '',
    derivationChain: [],
  };

  artifact.contentHash = hashContent(JSON.stringify(artifact.content));
  governanceArtifactRegistry.register(artifact as any);
  logger.info('Regression fixture registered', { profileName });
}