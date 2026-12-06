import type { Flags } from '@senars/util/cli';
import { getObserveProgram, type ScenarioProfile } from '../programs.js';
import { type ObserveRunResult, observeRunBatch, renderBatchSummaryReport } from '../run/index.js';
import { applySurfaceOptions, fail } from './helpers.js';

async function cmdBatch(flags: Flags, { deps }: { deps: any }): Promise<number> {
  const programsStr = flags.str('--programs', '') || flags.str('-p', '');
  if (!programsStr) return fail('Error: --programs required (comma-separated)');

  const programIds = programsStr.split(',').map((s: string) => s.trim()) as ScenarioProfile[];
  const programs = await Promise.all(
    programIds.map((id) => getObserveProgram(id, `cli-${Date.now()}-${id}`))
  );

  for (const program of programs) applySurfaceOptions(program, flags);

  const parallel = flags.num('--parallel', 1);
  console.log(
    `Running batch: ${programIds.join(', ')} ${parallel > 1 ? `(parallel=${parallel})` : ''}`
  );
  const batchResult = await observeRunBatch({
    programs,
    deps,
    runReview: true,
    parallel,
    onProgress: (completed: number, total: number, result: ObserveRunResult) => {
      console.log(
        `  [${completed}/${total}] ${result.manifest.program?.name ?? 'unknown'}: ${result.verdict.overall.toUpperCase()} (${result.verdict.findings.length} findings)`
      );
    },
  });

  console.log('\nBatch Summary:');
  console.log(`  Total: ${batchResult.summary.total}`);
  console.log(
    `  Passed: ${batchResult.summary.passed}, Warned: ${batchResult.summary.warned}, Failed: ${batchResult.summary.failed}, Uncertain: ${batchResult.summary.uncertain}`
  );
  console.log(`  Total Findings: ${batchResult.summary.totalFindings}`);
  console.log(`  Duration: ${(batchResult.summary.totalDurationMs / 1000).toFixed(1)}s`);

  if (flags.has('--json'))
    console.log('\n--- JSON Output ---\n' + JSON.stringify(batchResult, null, 2));
  else
    console.log(
      '\n--- Summary Report ---\n' +
        renderBatchSummaryReport(batchResult.summary, batchResult.results)
    );

  return batchResult.summary.failed > 0 ? 1 : 0;
}

export const batchCommand = {
  name: 'batch',
  description: 'Run multiple programs in batch',
  usage:
    'senars observe batch --programs <id1,id2,...> [--parallel <N>] [--live] [--surfaces console,ui] [--ui-url <url>] [--json]',
  execute: cmdBatch,
};
