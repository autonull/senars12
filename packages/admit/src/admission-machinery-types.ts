/** Admission machinery contracts — proposals, ports, and config. */

import type { TimestampMs } from '@senars/kernel/env';
import type { TestRunResult } from '@senars/tools/adapters/shadow-worktree';

/** Admission proposal. */
export interface AdmissionProposal {
  /** Proposal ID. */
  id: string;
  /** Proposal kind. */
  kind: 'code' | 'rule' | 'skill' | 'faculty' | 'config' | 'tool';
  /** Title. */
  title: string;
  /** Description. */
  description: string;
  /** Target artifact (if modifying existing). */
  targetArtifactId?: string;
  /** Shadow worktree ID. */
  worktreeId: string;
  /** Diff. */
  diff: string;
  /** Test results. */
  testResult: TestRunResult;
  /** Status. */
  status: 'pending' | 'approved' | 'rejected' | 'merged' | 'rolled-back';
  /** Created at. */
  createdAt: TimestampMs;
  /** Approved at. */
  approvedAt?: TimestampMs;
  /** Approved by. */
  approvedBy?: string;
  /** Merged at. */
  mergedAt?: TimestampMs;
  /** Rollback reason. */
  rollbackReason?: string;
  /** Metadata. */
  metadata: Record<string, unknown>;
}

/** External runner interface. */
export interface ExternalRunner {
  /** Validate a proposal. */
  validate(
    proposal: AdmissionProposal
  ): Promise<{ passed: boolean; reason: string; evidence: Record<string, unknown> }>;
  /** Get validation history. */
  getHistory(
    proposalId: string
  ): Promise<{ passed: boolean; reason: string; timestamp: TimestampMs }[]>;
}

/** Human approval interface. */
export interface HumanApproval {
  /** Request approval. */
  request(proposal: AdmissionProposal): Promise<{ approved: boolean; feedback?: string }>;
  /** Get approval status. */
  getStatus(
    proposalId: string
  ): Promise<{ approved: boolean; feedback?: string; timestamp: TimestampMs } | null>;
}

/** Admission machinery config. */
export interface AdmissionMachineryConfig {
  /** Workspace root. */
  workspaceRoot: string;
  /** External runner. */
  externalRunner: ExternalRunner;
  /** Human approval. */
  humanApproval: HumanApproval;
  /** Auto-merge after approval. */
  autoMerge: boolean;
  /** Max concurrent proposals. */
  maxConcurrent: number;
  /** Proposal TTL (ms). */
  proposalTtl: number;
}

