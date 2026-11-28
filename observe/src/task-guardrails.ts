import { PatchRiskClassifier } from '@senars/governance/pipeline';
import type { PatchProposal, RiskLevel } from '@senars/schemas/governance';
import type { ObserveProgram } from './programs.js';

export const GUARDRAIL_FILES = [
  'observe/src/schema.ts',
  'observe/src/checks.ts',
  'observe/src/review.ts',
  'observe/src/programs.ts',
  'src/tools/adapters/scenario-profiles.ts',
];

export function deriveDoNotEdit(program: ObserveProgram): string[] {
  const files = [...GUARDRAIL_FILES];
  if (program.metadata.profile !== 'auto') files.push(`observe/programs/${program.metadata.profile}.observe.ts`);
  return [...new Set(files)];
}

export function classifyRisk(doNotEdit: string[]): 'low' | 'medium' | 'high' {
  const assessment = new PatchRiskClassifier().classify(makeRiskPatch(doNotEdit, 'observe-runner'));
  return assessment.risk.toLowerCase() as 'low' | 'medium' | 'high';
}

export function makeRiskPatch(affectedFiles: string[], agentSignature: string): PatchProposal {
  return {
    proposalId: `risk-check-${Date.now()}`,
    patchRef: '', baseCommit: '', patchDiff: '',
    ciResults: { test: true, typecheck: true, lint: true, durationMs: 0 },
    riskSelfAssessment: 'LOW' as RiskLevel,
    affectedComponents: [], affectedFiles,
    linesAdded: 0, linesRemoved: 0,
    rationale: 'Grader guard risk classification',
    timestamp: Date.now(), agentSignature,
  };
}