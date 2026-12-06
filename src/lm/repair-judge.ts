import type {
  CheckResult,
  Finding,
  PatchProposal,
  RepairTask,
  Verdict,
} from '@senars/observe/schema';
import { createLogger } from '@senars/util/logger';
import type { ILMService } from '../lm/interfaces';
import { type RepairJudgeOutput, RepairJudgeSchema } from './schemas/repair-judge';

const logger = createLogger({ scope: 'RepairJudge' });

/**
 * LM-as-judge for repair hypotheses — evaluates patch correctness using an LLM.
 * Used during verification and promotion to assess if a proposed fix is likely correct.
 */
export class RepairJudge {
  private readonly lm: ILMService;

  constructor(lm: ILMService) {
    this.lm = lm;
  }

  /**
   * Judge a repair task and its proposed patches.
   * Returns an assessment of whether the patches are likely to fix the issue.
   */
  async judge(
    task: RepairTask,
    verdict: Verdict,
    checks: CheckResult[]
  ): Promise<RepairJudgeOutput> {
    const prompt = this.buildJudgePrompt(task, verdict, checks);

    try {
      const result = await this.lm.generateObject(prompt, RepairJudgeSchema, {
        task: 'structured',
      });

      logger.info('Repair judge assessment', {
        taskId: task.taskId,
        approved: result.approved,
        confidence: result.confidence,
      });

      return result;
    } catch (error) {
      logger.warn('Repair judge failed, using fallback', { error });
      return this.fallbackJudge(task, verdict, checks);
    }
  }

  /**
   * Judge a single patch proposal.
   */
  async judgePatch(task: RepairTask, patch: PatchProposal): Promise<RepairJudgeOutput> {
    const prompt = this.buildPatchPrompt(task, patch);

    try {
      const result = await this.lm.generateObject(prompt, RepairJudgeSchema, {
        task: 'structured',
      });

      return result;
    } catch (error) {
      logger.warn('Repair judge patch failed, using fallback', { error });
      return this.fallbackJudgePatch(task, patch);
    }
  }

  private buildJudgePrompt(task: RepairTask, verdict: Verdict, checks: CheckResult[]): string {
    const findings = task.findings.map((f) => `- ${f.signature}: ${f.claim}`).join('\n');
    const failedChecks = checks
      .filter((c) => !c.passed)
      .map((c) => `- ${c.checkId}: ${c.details}`)
      .join('\n');
    const patches =
      task.suggestedPatches?.map((p) => `- ${p.patchRef}: ${p.rationale}`).join('\n') ?? 'None';

    return `You are an expert system repair judge for SeNARS (Self-Improving Non-Axiomatic Reasoning System).

TASK: ${task.taskId}
PROGRAM: ${task.program.name}
RISK TIER: ${task.riskTier}
SEED: ${task.seed}

FINDINGS FROM OBSERVATION:
${findings}

FAILED CHECKS:
${failedChecks}

PROPOSED PATCHES:
${patches}

BASELINE GIT SHA: ${task.baselineGitSha}

Evaluate whether the proposed patches are likely to resolve the findings without introducing new issues.
Consider:
1. Does the patch address the root cause of each finding?
2. Is the change minimal and targeted?
3. Could the change break existing functionality?
4. Is the risk tier appropriate for the change?

Output your assessment as JSON matching the RepairJudgeSchema.`;
  }

  private buildPatchPrompt(task: RepairTask, patch: PatchProposal): string {
    return `You are an expert system repair judge for SeNARS.

TASK: ${task.taskId}
PATCH: ${patch.patchRef}
RATIONALE: ${patch.rationale}
AFFECTED FILES: ${patch.affectedFiles.join(', ')}
RISK SELF-ASSESSMENT: ${patch.riskSelfAssessment}
PATCH DIFF:
\`\`\`diff
${patch.patchDiff}
\`\`\`

Evaluate this specific patch proposal. Is it likely to fix the issue? Are there any risks?
Output as JSON matching RepairJudgeSchema.`;
  }

  private fallbackJudge(
    task: RepairTask,
    _verdict: Verdict,
    _checks: CheckResult[]
  ): RepairJudgeOutput {
    // Fallback: approve low-risk patches that target config changes
    const hasConfigPatches =
      task.suggestedPatches?.some((p) =>
        p.affectedFiles.some((f) => f.endsWith('.json') || f.includes('config'))
      ) ?? false;

    const approved = task.riskTier === 'low' && hasConfigPatches;

    return {
      approved,
      confidence: approved ? 0.7 : 0.3,
      reasoning: approved
        ? 'Low-risk config patch targeting observed failure mode'
        : 'Insufficient evidence for approval without LLM judgment',
      risks: approved ? [] : ['LLM judge unavailable', 'Risk tier not low'],
      suggestedChanges: [],
    };
  }

  private fallbackJudgePatch(_task: RepairTask, patch: PatchProposal): RepairJudgeOutput {
    const isConfigPatch = patch.affectedFiles.some(
      (f) => f.endsWith('.json') || f.includes('config')
    );
    const approved = patch.riskSelfAssessment === 'LOW' && isConfigPatch;

    return {
      approved,
      confidence: approved ? 0.7 : 0.3,
      reasoning: approved ? 'Low-risk config patch' : 'LLM judge unavailable',
      risks: approved ? [] : ['LLM judge unavailable'],
      suggestedChanges: [],
    };
  }
}
