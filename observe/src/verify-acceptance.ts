import { execSync } from 'node:child_process';
import { PatchRiskClassifier } from '@senars/governance/pipeline';
import type { RepairTask, Verdict, CheckResult, Manifest } from './schema.js';
import type { PatchProposal, RiskLevel } from '@senars/schemas/governance';
import { makeRiskPatch } from './task-guardrails.js';
import { getLogger } from './logger.js';

const logger = getLogger('VerifyAcceptance');

export interface VerifyResult {
  accepted: boolean;
  runId: string;
  criteria: {
    resolve: Record<string, boolean>;
    noNewFindings: boolean;
    checksPass: boolean;
    durationOk: boolean;
  };
  details: string[];
  newVerdict?: Verdict;
  newChecks?: CheckResult[];
  firstDivergentMark?: string;
}

export async function checkGraderGuard(task: RepairTask, worktreePath: string): Promise<{ passed: boolean; reason: string }> {
  try {
    const diffOutput = execSync(`git diff ${task.baselineGitSha} -- ${task.doNotEdit.join(' ')}`, { cwd: worktreePath, encoding: 'utf-8' }).trim();
    if (diffOutput) return { passed: false, reason: `Grader files modified: ${task.doNotEdit.join(', ')}` };

    const assessment = new PatchRiskClassifier().classify(makeRiskPatch(task.doNotEdit, 'observe-verify'));
    if (assessment.risk === 'HIGH') {
      return { passed: false, reason: `PatchRiskClassifier: HIGH risk on grader files (${assessment.factors.map((f: { factor: string }) => f.factor).join(', ')})` };
    }
    return { passed: true, reason: 'Grader guard passed' };
  } catch (error) {
    return { passed: false, reason: `Grader guard check failed: ${error instanceof Error ? error.message : String(error)}` };
  }
}

export function evaluateAcceptance(task: RepairTask, verdict: Verdict, checks: CheckResult[]): VerifyResult['criteria'] {
  const baselineSignatures = new Set(task.acceptance.resolve);
  const newFindingSignatures = new Set(verdict.findings.map((f) => f.signature));
  const newCheckIds = new Set(checks.filter((c) => !c.passed).map((c) => c.checkId));

  const resolve: Record<string, boolean> = {};
  for (const sig of baselineSignatures) resolve[sig] = !newFindingSignatures.has(sig) && !newCheckIds.has(sig);

  const noNewFindings = !verdict.findings.some((f) => f.severity === 'warn' || f.severity === 'fail') &&
    !(newFindingSignatures.size > baselineSignatures.size);

  return { resolve, noNewFindings, checksPass: checks.every((c) => c.passed), durationOk: true };
}

export function buildDetails(criteria: VerifyResult['criteria'], task: RepairTask, verdict: Verdict): string[] {
  const details = Object.entries(criteria.resolve).map(([sig, resolved]) =>
    `${resolved ? '✅' : '❌'} Resolve ${sig}: ${resolved ? 'cleared' : 'still present'}`);
  details.push(`${criteria.noNewFindings ? '✅' : '❌'} No new findings ≥ warn: ${criteria.noNewFindings}`);
  details.push(`${criteria.checksPass ? '✅' : '❌'} All checks pass: ${criteria.checksPass}`);
  details.push(`${criteria.durationOk ? '✅' : '❌'} Duration within cap: ${criteria.durationOk}`);

  if (!criteria.noNewFindings) {
    for (const finding of verdict.findings) {
      if ((finding.severity === 'warn' || finding.severity === 'fail') && !task.acceptance.resolve.includes(finding.signature)) {
        details.push(`  New finding: ${finding.signature} (${finding.severity}) - ${finding.claim}`);
      }
    }
  }
  return details;
}

export function rejected(reason: string): VerifyResult {
  return { accepted: false, runId: '', criteria: { resolve: {}, noNewFindings: false, checksPass: false, durationOk: true }, details: [reason] };
}