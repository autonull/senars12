/** Appraisal metrics collector. */

import type { AppraisalMetrics } from './appraisal-types';

/** Metrics collector for appraisal. */
export class AppraisalMetricsCollector {
  private iteration = 0;
  private tokensUsed = 0;
  private oracleCalls = 0;
  private oracleSuccesses = 0;
  private contractViolations = 0;
  private contractChecks = 0;
  private beliefsStart = 0;
  private beliefsCurrent = 0;
  private goalsAchieved = 0;
  private goalsTotal = 0;
  private contradictions = 0;
  private uniqueTasks = new Set<string>();
  private totalTasks = 0;
  private fallbacksUsed = 0;
  private totalFacultyCalls = 0;

  /** Start a new iteration. */
  startIteration(beliefsCount: number): void {
    this.iteration++;
    if (this.iteration === 1) this.beliefsStart = beliefsCount;
    this.beliefsCurrent = beliefsCount;
    this.uniqueTasks.clear();
  }

  /** Record token usage. */
  recordTokens(tokens: number): void {
    this.tokensUsed += tokens;
  }

  /** Record oracle call. */
  recordOracleCall(success: boolean): void {
    this.oracleCalls++;
    if (success) this.oracleSuccesses++;
  }

  /** Record contract check. */
  recordContractCheck(passed: boolean): void {
    this.contractChecks++;
    if (!passed) this.contractViolations++;
  }

  /** Record goal achievement. */
  recordGoalAchieved(): void {
    this.goalsAchieved++;
    this.goalsTotal++;
  }

  /** Record goal failed. */
  recordGoalFailed(): void {
    this.goalsTotal++;
  }

  /** Record contradiction. */
  recordContradiction(): void {
    this.contradictions++;
  }

  /** Record task processed. */
  recordTask(task: string): void {
    this.totalTasks++;
    this.uniqueTasks.add(task);
  }

  /** Record fallback used. */
  recordFallback(): void {
    this.fallbacksUsed++;
    this.totalFacultyCalls++;
  }

  /** Record faculty call. */
  recordFacultyCall(): void {
    this.totalFacultyCalls++;
  }

  /** Build metrics snapshot. */
  buildMetrics(): AppraisalMetrics {
    return {
      tokensPerIteration: this.iteration > 0 ? this.tokensUsed / this.iteration : 0,
      timePerIteration: 0, // Would be tracked separately
      oracleCallsPerIteration: this.iteration > 0 ? this.oracleCalls / this.iteration : 0,
      oracleSuccessRate: this.oracleCalls > 0 ? this.oracleSuccesses / this.oracleCalls : 1,
      contractViolationRate:
        this.contractChecks > 0 ? this.contractViolations / this.contractChecks : 0,
      beliefGrowthRate:
        this.iteration > 1 ? (this.beliefsCurrent - this.beliefsStart) / this.iteration : 0,
      goalAchievementRate: this.goalsTotal > 0 ? this.goalsAchieved / this.goalsTotal : 0,
      contradictionRate: this.totalTasks > 0 ? this.contradictions / this.totalTasks : 0,
      uniqueTasksRatio: this.totalTasks > 0 ? this.uniqueTasks.size / this.totalTasks : 0,
      fallbackUsageRate:
        this.totalFacultyCalls > 0 ? this.fallbacksUsed / this.totalFacultyCalls : 0,
    };
  }

  /** Reset for new appraisal window. */
  reset(): void {
    this.iteration = 0;
    this.tokensUsed = 0;
    this.oracleCalls = 0;
    this.oracleSuccesses = 0;
    this.contractViolations = 0;
    this.contractChecks = 0;
    this.beliefsStart = 0;
    this.beliefsCurrent = 0;
    this.goalsAchieved = 0;
    this.goalsTotal = 0;
    this.contradictions = 0;
    this.uniqueTasks.clear();
    this.totalTasks = 0;
    this.fallbacksUsed = 0;
    this.totalFacultyCalls = 0;
  }
}
