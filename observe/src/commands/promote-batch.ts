import type { Flags } from '@senars/util/cli';
import { promoteRunBatch } from '../promote/index.js';
import { fail } from './helpers.js';

async function cmdPromoteBatch(flags: Flags): Promise<number> {
  const runsStr = flags.str('--runs', '') || flags.str('-r', '');
  if (!runsStr) return fail('Error: --runs required (comma-separated)');

  const runIds = runsStr.split(',').map((s: string) => s.trim());
  console.log(`Promoting ${runIds.length} run(s)...`);

  const batchResult = await promoteRunBatch({
    runIds,
    onProgress: (
      completed: number,
      total: number,
      result: { profileName: string; hardeningSuggestion?: string }
    ) =>
      console.log(
        `  [${completed}/${total}] ${result.profileName || 'failed'}: ${result.hardeningSuggestion ? 'hardening suggested' : 'no hardening'}`
      ),
  });

  console.log('\nPromote Batch Summary:');
  console.log(`  Total: ${batchResult.summary.total}`);
  console.log(`  Succeeded: ${batchResult.summary.succeeded}`);
  console.log(`  Failed: ${batchResult.summary.failed}`);
  console.log(`  Total Hardening Suggestions: ${batchResult.summary.totalClearedSignatures}`);

  return batchResult.summary.failed > 0 ? 1 : 0;
}

export const promoteBatchCommand = {
  name: 'promote-batch',
  description: 'Promote multiple runs to regression fixtures',
  usage: 'senars observe promote-batch --runs <id1,id2,...>',
  execute: cmdPromoteBatch,
};
