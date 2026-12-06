import { execSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { governanceArtifactRegistry } from '@senars/governance/artifacts';
import { PatchRiskClassifier } from '@senars/governance/pipeline';
import type { PatchProposal, RiskLevel } from '@senars/schemas/governance';
import { hashContent } from './bundle.js';
import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';

const logger = getLogger('TaskGuardrails');

export const GUARDRAIL_FILES = [
  'observe/src/schema.ts',
  'observe/src/checks.ts',
  'observe/src/review.ts',
  'observe/src/programs.ts',
  'src/tools/adapters/scenario-profiles.ts',
] as const;

export type GuardrailFile = (typeof GUARDRAIL_FILES)[number];

export function deriveDoNotEdit(program: ObserveProgram): string[] {
  const files: string[] = [...GUARDRAIL_FILES];
  if (program.metadata.profile !== 'auto')
    files.push(`observe/programs/${program.metadata.profile}.observe.ts`);
  return [...new Set(files)];
}

export function classifyRisk(doNotEdit: string[]): 'low' | 'medium' | 'high' {
  const assessment = new PatchRiskClassifier().classify(makeRiskPatch(doNotEdit, 'observe-runner'));
  return assessment.risk.toLowerCase() as 'low' | 'medium' | 'high';
}

export function makeRiskPatch(affectedFiles: string[], agentSignature: string): PatchProposal {
  return {
    proposalId: `risk-check-${Date.now()}`,
    patchRef: '',
    baseCommit: '',
    patchDiff: '',
    ciResults: { test: true, typecheck: true, lint: true, durationMs: 0 },
    riskSelfAssessment: 'LOW' as RiskLevel,
    affectedComponents: [],
    affectedFiles,
    linesAdded: 0,
    linesRemoved: 0,
    rationale: 'Grader guard risk classification',
    timestamp: Date.now(),
    agentSignature,
  };
}

export async function checkGraderGuard(
  doNotEdit: string[],
  worktreePath: string,
  agentSignature: string
): Promise<{ passed: boolean; reason: string }> {
  try {
    const diffOutput = execSync(`git diff ${doNotEdit.join(' ')}`, {
      cwd: worktreePath,
      encoding: 'utf-8',
    }).trim();
    if (diffOutput)
      return { passed: false, reason: `Grader files modified: ${doNotEdit.join(', ')}` };

    const assessment = new PatchRiskClassifier().classify(makeRiskPatch(doNotEdit, agentSignature));
    if (assessment.risk === 'HIGH') {
      return {
        passed: false,
        reason: `PatchRiskClassifier: HIGH risk on grader files (${assessment.factors.map((f: { factor: string }) => f.factor).join(', ')})`,
      };
    }
    return { passed: true, reason: 'Grader guard passed' };
  } catch (error) {
    return {
      passed: false,
      reason: `Grader guard check failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
