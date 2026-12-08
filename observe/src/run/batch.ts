import { join } from 'node:path';
import { withSpan } from '@senars/otel';
import type { ScenarioRunnerDeps } from '@senars/tools/adapters';
import type { ObserveProgram } from '../programs.js';
import { type ObserveRunResult, observeRun } from './index.js';

export interface BatchRunOptions {
  programs: ObserveProgram[];
  deps: ScenarioRunnerDeps;
  baseBundleDir?: string;
  runReview?: boolean;
  onProgress?: (completed: number, total: number, result: ObserveRunResult) => void;
  parallel?: number; // Number of concurrent runs (default: 1 = sequential)
}

export interface BatchRunResult {
  results: ObserveRunResult[];
  summary: BatchSummary;
}

export interface BatchSummary {
  total: number;
  passed: number;
  warned: number;
  failed: number;
  uncertain: number;
  totalFindings: number;
  totalDurationMs: number;
}

export async function observeRunBatch(options: BatchRunOptions): Promise<BatchRunResult> {
  return withSpan(
    'observe.run_batch',
    {
      'observe.program_count': options.programs.length,
      'observe.parallel': options.parallel ?? 1,
    },
    async (span) => {
      const startTime = Date.now();
      const results: ObserveRunResult[] = [];
      const { programs, deps, baseBundleDir, runReview = true, onProgress, parallel = 1 } = options;

      if (parallel <= 1) {
        // Sequential execution (original behavior)
        for (let i = 0; i < programs.length; i++) {
          const program = programs[i]!;
          const bundleDir = baseBundleDir ? join(baseBundleDir, program.name) : undefined;

          const result = await observeRun({ program, deps, bundleDir, runReview });
          results.push(result);

          onProgress?.(i + 1, programs.length, result);
        }
      } else {
        // Parallel execution with concurrency limit
        const queue = [...programs];
        const running = new Set<Promise<void>>();
        let completed = 0;

        const runProgram = async (program: ObserveProgram, index: number): Promise<void> => {
          const bundleDir = baseBundleDir ? join(baseBundleDir, program.name) : undefined;
          const result = await observeRun({ program, deps, bundleDir, runReview });
          results[index] = result;
          completed++;
          onProgress?.(completed, programs.length, result);
        };

        for (let i = 0; i < programs.length; i++) {
          const program = programs[i]!;
          const promise: Promise<void> = runProgram(program, i).then(() => {
            running.delete(promise);
          });
          running.add(promise);

          if (running.size >= parallel) {
            await Promise.race(running);
          }
        }

        // Wait for all remaining
        await Promise.all(running);
      }

      // Sort results to maintain original order (they may complete out of order in parallel mode)
      results.sort((a, b) => {
        const aIdx = programs.findIndex((p) => p.name === a.manifest.program?.name);
        const bIdx = programs.findIndex((p) => p.name === b.manifest.program?.name);
        return aIdx - bIdx;
      });

      const summary = computeBatchSummary(results, Date.now() - startTime);
      span.setAttribute('observe.duration_ms', summary.totalDurationMs);
      span.setAttribute('observe.passed', summary.passed);
      span.setAttribute('observe.warned', summary.warned);
      span.setAttribute('observe.failed', summary.failed);
      span.setAttribute('observe.uncertain', summary.uncertain);
      span.setAttribute('observe.total_findings', summary.totalFindings);

      return { results, summary };
    }
  );
}

function computeBatchSummary(results: ObserveRunResult[], totalDurationMs: number): BatchSummary {
  const verdictCounts = results.reduce(
    (acc, r) => {
      acc[r.verdict.overall] = (acc[r.verdict.overall] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );
  return {
    total: results.length,
    passed: verdictCounts.pass ?? 0,
    warned: verdictCounts.warn ?? 0,
    failed: verdictCounts.fail ?? 0,
    uncertain: verdictCounts.uncertain ?? 0,
    totalFindings: results.reduce((sum, r) => sum + r.verdict.findings.length, 0),
    totalDurationMs,
  };
}

export function renderBatchSummaryReport(
  summary: BatchSummary,
  results: ObserveRunResult[]
): string {
  const lines: string[] = [
    '# Observe Batch Run Summary',
    '',
    `**Total Runs:** ${summary.total}`,
    `**Duration:** ${(summary.totalDurationMs / 1000).toFixed(1)}s`,
    '',
    '## Verdict Distribution',
    '',
    `- ✅ Passed: ${summary.passed}`,
    `- ⚠️ Warned: ${summary.warned}`,
    `- ❌ Failed: ${summary.failed}`,
    `- ❓ Uncertain: ${summary.uncertain}`,
    '',
    `**Total Findings:** ${summary.totalFindings}`,
    '',
    '## Run Details',
    '',
  ];

  for (const result of results) {
    const status =
      result.verdict.overall === 'pass'
        ? '✅'
        : result.verdict.overall === 'warn'
          ? '⚠️'
          : result.verdict.overall === 'fail'
            ? '❌'
            : '❓';
    lines.push(
      `### ${status} ${result.manifest.program?.name ?? 'unknown'} (\`${result.runId}\`)`,
      `- **Verdict:** ${result.verdict.overall.toUpperCase()}`,
      `- **Findings:** ${result.verdict.findings.length}`,
      `- **Checks:** ${result.checks.filter((c) => c.passed).length}/${result.checks.length} passed`,
      `- **Bundle:** ${result.bundleDir}`,
      `- **Report:** ${result.reportPath}`,
      ''
    );
  }

  return lines.join('\n');
}
