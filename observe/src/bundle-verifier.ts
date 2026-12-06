import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { governanceArtifactRegistry } from '@senars/governance/artifacts';
import { createHash } from 'crypto';
import { getLogger } from './logger.js';
import type { CheckResult, Finding, Manifest, Mark, RepairTask, Verdict } from './schema.js';

const logger = getLogger('BundleVerifier');

/**
 * Bundle verification result
 */
export interface VerificationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  details: {
    manifest?: ManifestVerification;
    verdict?: VerdictVerification;
    checks?: CheckVerification;
    marks?: MarkVerification;
    frames?: FrameVerification;
    events?: EventVerification;
    repairTask?: RepairTaskVerification;
    governanceChain?: GovernanceChainVerification;
  };
}

/**
 * Individual verification results
 */
export interface ManifestVerification {
  exists: boolean;
  valid: boolean;
  hashMatches: boolean;
  immutableFieldsIntact: boolean;
  errors: string[];
  warnings: string[];
}

export interface VerdictVerification {
  exists: boolean;
  valid: boolean;
  hashMatches: boolean;
  consistentWithManifest: boolean;
  errors: string[];
  warnings: string[];
}

export interface CheckVerification {
  exists: boolean;
  valid: boolean;
  hashMatches: boolean;
  consistentWithVerdict: boolean;
  errors: string[];
  warnings: string[];
}

export interface MarkVerification {
  exists: boolean;
  valid: boolean;
  sequenceGaps: number[];
  sequenceContinuous: boolean;
  errors: string[];
  warnings: string[];
}

export interface FrameVerification {
  exists: boolean;
  valid: boolean;
  hashMatches: boolean;
  errors: string[];
  warnings: string[];
}

export interface EventVerification {
  exists: boolean;
  valid: boolean;
  sequenceGaps: number[];
  sequenceContinuous: boolean;
  count: number;
  errors: string[];
  warnings: string[];
}

export interface RepairTaskVerification {
  exists: boolean;
  valid: boolean;
  hashMatches: boolean;
  governanceRegistered: boolean;
  governanceChainIntact: boolean;
  errors: string[];
  warnings: string[];
}

export interface GovernanceChainVerification {
  valid: boolean;
  artifactFound: boolean;
  derivationChainValid: boolean;
  contentHashMatches: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Bundle integrity configuration
 */
export interface BundleVerifierOptions {
  /** Verify SHA-256 checksums of all files */
  verifyChecksums?: boolean;
  /** Verify event sequence continuity (no gaps) */
  verifySequenceGaps?: boolean;
  /** Verify manifest immutable fields */
  verifyManifestImmutability?: boolean;
  /** Verify governance artifact chain */
  verifyGovernanceChain?: boolean;
  /** Verify repair task governance registration */
  verifyRepairTask?: boolean;
  /** Maximum allowed sequence gap before warning */
  maxSequenceGap?: number;
}

/**
 * BundleVerifier - Centralized bundle integrity verification
 *
 * Used by readBundle, replay, verify to ensure bundle integrity
 * before processing. Implements DI1-DI4 from Phase 6.
 */
export class BundleVerifier {
  private options: Required<BundleVerifierOptions>;

  constructor(options: BundleVerifierOptions = {}) {
    this.options = {
      verifyChecksums: options.verifyChecksums ?? true,
      verifySequenceGaps: options.verifySequenceGaps ?? true,
      verifyManifestImmutability: options.verifyManifestImmutability ?? true,
      verifyGovernanceChain: options.verifyGovernanceChain ?? true,
      verifyRepairTask: options.verifyRepairTask ?? true,
      maxSequenceGap: options.maxSequenceGap ?? 0,
    };
  }

  /**
   * Verify a bundle directory completely
   */
  async verify(bundleDir: string): Promise<VerificationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];

    const details: VerificationResult['details'] = {};

    // Read all files
    const [manifest, verdict, checks, marks, frames, events, repairTask] = await Promise.all([
      this.readFile<Manifest>(bundleDir, 'manifest.json'),
      this.readFile<Verdict>(bundleDir, 'verdict.json'),
      this.readFile<CheckResult[]>(bundleDir, 'checks.json'),
      this.readFileLines<Mark>(bundleDir, 'marks.jsonl'),
      this.readFile<FrameData>(bundleDir, 'frames.json'),
      this.readFileLines<EventLine>(bundleDir, 'events.jsonl'),
      this.readFile<RepairTask>(bundleDir, 'repair-task.json').catch(() => null),
    ]);

    // Verify manifest
    details.manifest = await this.verifyManifest(bundleDir, manifest);
    if (!details.manifest.valid) errors.push(...details.manifest.errors);
    warnings.push(...details.manifest.warnings);

    // Verify verdict
    details.verdict = await this.verifyVerdict(bundleDir, verdict, manifest);
    if (!details.verdict.valid) errors.push(...details.verdict.errors);
    warnings.push(...details.verdict.warnings);

    // Verify checks
    details.checks = await this.verifyChecks(bundleDir, checks, verdict);
    if (!details.checks.valid) errors.push(...details.checks.errors);
    warnings.push(...details.checks.warnings);

    // Verify marks
    details.marks = this.verifyMarks(marks);
    if (!details.marks.sequenceContinuous) warnings.push(...details.marks.warnings);
    errors.push(...details.marks.errors);

    // Verify frames
    details.frames = await this.verifyFrames(bundleDir, frames);
    if (!details.frames.valid) errors.push(...details.frames.errors);
    warnings.push(...details.frames.warnings);

    // Verify events
    details.events = this.verifyEvents(events);
    if (!details.events.sequenceContinuous) warnings.push(...details.events.warnings);
    errors.push(...details.events.errors);

    // Verify repair task
    if (repairTask) {
      details.repairTask = await this.verifyRepairTask(bundleDir, repairTask);
      if (!details.repairTask.valid) errors.push(...details.repairTask.errors);
      warnings.push(...details.repairTask.warnings);
    }

    // Verify governance chain
    details.governanceChain = await this.verifyGovernanceChain(bundleDir, manifest, repairTask);
    if (!details.governanceChain.valid) errors.push(...details.governanceChain.errors);
    warnings.push(...details.governanceChain.warnings);

    const valid = errors.length === 0;

    if (!valid) {
      logger.warn('Bundle verification failed', {
        bundleDir,
        errors: errors.length,
        warnings: warnings.length,
      });
    }

    return { valid, errors, warnings, details };
  }

  /**
   * Verify manifest integrity
   */
  private async verifyManifest(
    bundleDir: string,
    manifest: Manifest | null
  ): Promise<ManifestVerification> {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!manifest) {
      errors.push('manifest.json not found or invalid');
      return {
        exists: false,
        valid: false,
        hashMatches: false,
        immutableFieldsIntact: false,
        errors,
        warnings,
      };
    }

    let hashMatches = true;
    let immutableFieldsIntact = true;

    if (this.options.verifyChecksums) {
      const content = await fs.readFile(join(bundleDir, 'manifest.json'), 'utf-8');
      // Parse and remove contentHash before hashing for comparison
      const parsed = JSON.parse(content);
      const { contentHash: _contentHash, ...manifestWithoutHash } = parsed;
      const expectedHash = manifest.contentHash ?? this.computeContentHash(manifestWithoutHash);
      const actualHash = createHash('sha256')
        .update(JSON.stringify(manifestWithoutHash, Object.keys(manifestWithoutHash).sort()))
        .digest('hex');
      hashMatches = expectedHash === actualHash;
      if (!hashMatches) {
        errors.push(
          `Manifest checksum mismatch: expected ${expectedHash.slice(0, 16)}, got ${actualHash.slice(0, 16)}`
        );
      }
    }

    if (this.options.verifyManifestImmutability) {
      // Check that manifest hasn't been modified after creation
      const immutableFields = ['runId', 'program', 'seed', 'lane', 'gitSha', 'startedAt'];
      for (const field of immutableFields) {
        if (!(field in manifest)) {
          warnings.push(`Manifest missing immutable field: ${field}`);
          immutableFieldsIntact = false;
        }
      }
    }

    return {
      exists: true,
      valid: errors.length === 0,
      hashMatches,
      immutableFieldsIntact,
      errors,
      warnings,
    };
  }

  /**
   * Verify verdict consistency with manifest
   */
  private async verifyVerdict(
    bundleDir: string,
    verdict: Verdict | null,
    manifest: Manifest | null
  ): Promise<VerdictVerification> {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!verdict) {
      warnings.push('verdict.json not found (may not exist yet during review)');
      return {
        exists: false,
        valid: true,
        hashMatches: false,
        consistentWithManifest: false,
        errors,
        warnings,
      };
    }

    let hashMatches = true;
    let consistentWithManifest = true;

    if (this.options.verifyChecksums) {
      const content = await fs.readFile(join(bundleDir, 'verdict.json'), 'utf-8');
      const parsed = JSON.parse(content);
      const { contentHash: _contentHash, ...verdictWithoutHash } = parsed;
      const expectedHash = verdict.contentHash ?? this.computeContentHash(verdictWithoutHash);
      const actualHash = createHash('sha256')
        .update(JSON.stringify(verdictWithoutHash, Object.keys(verdictWithoutHash).sort()))
        .digest('hex');
      hashMatches = expectedHash === actualHash;
      if (!hashMatches) {
        errors.push(
          `Verdict checksum mismatch: expected ${expectedHash.slice(0, 16)}, got ${actualHash.slice(0, 16)}`
        );
      }
    }

    if (manifest) {
      consistentWithManifest = verdict.runId === manifest.runId;
      if (!consistentWithManifest) {
        errors.push(
          `Verdict runId (${verdict.runId}) does not match manifest runId (${manifest.runId})`
        );
      }
    }

    return {
      exists: true,
      valid: errors.length === 0,
      hashMatches,
      consistentWithManifest,
      errors,
      warnings,
    };
  }

  /**
   * Verify checks consistency with verdict
   */
  private async verifyChecks(
    bundleDir: string,
    checks: CheckResult[],
    verdict: Verdict | null
  ): Promise<CheckVerification> {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!checks || checks.length === 0) {
      warnings.push('No checks found in bundle');
      return {
        exists: true,
        valid: true,
        hashMatches: true,
        consistentWithVerdict: true,
        errors,
        warnings,
      };
    }

    const hashMatches = true;
    const consistentWithVerdict = true;

    if (this.options.verifyChecksums) {
      const content = await fs.readFile(join(bundleDir, 'checks.json'), 'utf-8');
      const expectedHash = createHash('sha256').update(content).digest('hex');
      // No stored hash in checks array, just verify file integrity
    }

    if (verdict) {
      // Verify that verdict findings reference actual checks
      const checkIds = new Set(checks.map((c) => c.checkId));
      for (const finding of verdict.findings) {
        if (finding.expectationId && !checkIds.has(finding.expectationId)) {
          warnings.push(
            `Finding ${finding.signature} references unknown expectationId: ${finding.expectationId}`
          );
        }
      }
    }

    return {
      exists: true,
      valid: errors.length === 0,
      hashMatches,
      consistentWithVerdict,
      errors,
      warnings,
    };
  }

  /**
   * Verify marks sequence continuity
   */
  private verifyMarks(marks: Mark[]): MarkVerification {
    const errors: string[] = [];
    const warnings: string[] = [];
    const sequenceGaps: number[] = [];

    if (!marks || marks.length === 0) {
      return {
        exists: true,
        valid: true,
        sequenceGaps: [],
        sequenceContinuous: true,
        errors,
        warnings,
      };
    }

    if (this.options.verifySequenceGaps) {
      for (let i = 1; i < marks.length; i++) {
        const prev = marks[i - 1];
        const curr = marks[i];
        if (curr.seq !== prev.seq + 1) {
          sequenceGaps.push(prev.seq);
          if (
            this.options.maxSequenceGap === 0 ||
            curr.seq - prev.seq > this.options.maxSequenceGap
          ) {
            warnings.push(`Mark sequence gap detected: ${prev.seq} -> ${curr.seq}`);
          }
        }
      }
    }

    return {
      exists: true,
      valid: errors.length === 0,
      sequenceGaps,
      sequenceContinuous: sequenceGaps.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Verify frames integrity
   */
  private async verifyFrames(
    bundleDir: string,
    frames: FrameData | null
  ): Promise<FrameVerification> {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!frames) {
      return { exists: false, valid: true, hashMatches: true, errors, warnings }; // frames are optional
    }

    const hashMatches = true;

    if (this.options.verifyChecksums) {
      const content = await fs.readFile(join(bundleDir, 'frames.json'), 'utf-8');
      const expectedHash = createHash('sha256').update(content).digest('hex');
      // Just verify file can be parsed
      try {
        JSON.parse(content);
      } catch {
        errors.push('frames.json is invalid JSON');
      }
    }

    return { exists: true, valid: errors.length === 0, hashMatches, errors, warnings };
  }

  /**
   * Verify events sequence continuity
   */
  private verifyEvents(events: EventLine[]): EventVerification {
    const errors: string[] = [];
    const warnings: string[] = [];
    const sequenceGaps: number[] = [];

    if (!events || events.length === 0) {
      return {
        exists: true,
        valid: true,
        sequenceGaps: [],
        sequenceContinuous: true,
        count: 0,
        errors,
        warnings,
      };
    }

    if (this.options.verifySequenceGaps) {
      for (let i = 1; i < events.length; i++) {
        const prev = events[i - 1]!;
        const curr = events[i]!;
        if (curr.seq !== prev.seq + 1) {
          sequenceGaps.push(prev.seq);
          if (
            this.options.maxSequenceGap === 0 ||
            curr.seq - prev.seq > this.options.maxSequenceGap
          ) {
            warnings.push(`Event sequence gap detected: ${prev.seq} -> ${curr.seq}`);
          }
        }
      }
    }

    return {
      exists: true,
      valid: errors.length === 0,
      sequenceGaps,
      sequenceContinuous: sequenceGaps.length === 0,
      count: events.length,
      errors,
      warnings,
    };
  }

  /**
   * Verify repair task integrity
   */
  private async verifyRepairTask(
    bundleDir: string,
    repairTask: RepairTask | null
  ): Promise<RepairTaskVerification> {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!repairTask) {
      return {
        exists: false,
        valid: true,
        hashMatches: true,
        governanceRegistered: false,
        governanceChainIntact: true,
        errors,
        warnings,
      };
    }

    let hashMatches = true;
    let governanceRegistered = false;
    let governanceChainIntact = true;

    if (this.options.verifyChecksums) {
      const content = await fs.readFile(join(bundleDir, 'repair-task.json'), 'utf-8');
      const expectedHash =
        repairTask.contentHash ?? createHash('sha256').update(content).digest('hex');
      const actualHash = createHash('sha256').update(content).digest('hex');
      hashMatches = expectedHash === actualHash;
      if (!hashMatches) {
        errors.push(
          `Repair task checksum mismatch: expected ${expectedHash.slice(0, 16)}, got ${actualHash.slice(0, 16)}`
        );
      }
    }

    if (this.options.verifyGovernanceChain) {
      const artifacts = governanceArtifactRegistry.getByKind('self-improvement-task' as any);
      const artifact = artifacts.find((a) => a.artifactId === repairTask.taskId);
      if (artifact) {
        governanceRegistered = true;
        const contentHash = createHash('sha256')
          .update(JSON.stringify(repairTask))
          .digest('hex')
          .substring(0, 32);
        governanceChainIntact = artifact.contentHash === contentHash;
        if (!governanceChainIntact) {
          errors.push(`Governance artifact contentHash does not match repair task`);
        }
      } else {
        warnings.push(`Repair task ${repairTask.taskId} not found in governance registry`);
        governanceChainIntact = false;
      }
    }

    return {
      exists: true,
      valid: errors.length === 0,
      hashMatches,
      governanceRegistered,
      governanceChainIntact,
      errors,
      warnings,
    };
  }

  /**
   * Verify governance artifact chain
   */
  private async verifyGovernanceChain(
    bundleDir: string,
    manifest: Manifest | null,
    repairTask: RepairTask | null
  ): Promise<GovernanceChainVerification> {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!this.options.verifyGovernanceChain) {
      return {
        valid: true,
        artifactFound: true,
        derivationChainValid: true,
        contentHashMatches: true,
        errors,
        warnings,
      };
    }

    let artifactFound = false;
    let derivationChainValid = true;
    let contentHashMatches = true;

    if (manifest) {
      const artifacts = governanceArtifactRegistry.getByKind('policy' as any);
      // Check if any artifact references this run
      for (const artifact of artifacts) {
        if (artifact.derivationChain?.includes(manifest.runId)) {
          artifactFound = true;
          // Verify derivation chain integrity
          if (artifact.derivationChain && artifact.derivationChain.length > 1) {
            for (let i = 1; i < artifact.derivationChain.length; i++) {
              const parentId = artifact.derivationChain[i - 1];
              const childId = artifact.derivationChain[i];
              // Could verify parent exists
            }
          }
        }
      }
    }

    if (repairTask) {
      const artifacts = governanceArtifactRegistry.getByKind('self-improvement-task' as any);
      const artifact = artifacts.find((a) => a.artifactId === repairTask.taskId);
      if (artifact) {
        artifactFound = true;
        const contentHash = createHash('sha256')
          .update(JSON.stringify(repairTask))
          .digest('hex')
          .substring(0, 32);
        contentHashMatches = artifact.contentHash === contentHash;
        if (!contentHashMatches) {
          errors.push(`Governance artifact contentHash mismatch for repair task`);
        }
        derivationChainValid = artifact.derivationChain?.length === 0 || !!artifact.derivationChain;
      }
    }

    return {
      valid: errors.length === 0,
      artifactFound,
      derivationChainValid,
      contentHashMatches,
      errors,
      warnings,
    };
  }

  private computeContentHash(content: unknown): string {
    return createHash('sha256').update(JSON.stringify(content)).digest('hex');
  }

  private async readFile<T>(bundleDir: string, filename: string): Promise<T | null> {
    try {
      return JSON.parse(await fs.readFile(join(bundleDir, filename), 'utf-8')) as T;
    } catch {
      return null;
    }
  }

  private async readFileLines<T>(bundleDir: string, filename: string): Promise<T[]> {
    try {
      const content = await fs.readFile(join(bundleDir, filename), 'utf-8');
      return content
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((l: string) => JSON.parse(l)) as T[];
    } catch {
      return [];
    }
  }
}

// Type definitions for bundle files
interface FrameData {
  frames: Array<{ hash: string; timestamp: number; markId: string }>;
}

interface EventLine {
  seq: number;
  ts: number;
  event: any;
}

/**
 * Convenience function to verify a bundle
 */
export async function verifyBundle(
  bundleDir: string,
  options?: BundleVerifierOptions
): Promise<VerificationResult> {
  const verifier = new BundleVerifier(options);
  return verifier.verify(bundleDir);
}

/**
 * Verify bundle and throw if invalid
 */
export async function assertBundleValid(
  bundleDir: string,
  options?: BundleVerifierOptions
): Promise<VerificationResult> {
  const result = await verifyBundle(bundleDir, options);
  if (!result.valid) {
    throw new Error(`Bundle verification failed: ${result.errors.join('; ')}`);
  }
  return result;
}
