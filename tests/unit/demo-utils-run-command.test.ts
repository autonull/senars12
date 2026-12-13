/**
 * scripts/lib/demo-utils `runCommand` settle semantics (S75 audit) — the
 * recorded Batch 41/42 remainder. Its `close` handler defaulted a null
 * exit code to 0: a signal-killed child (OOM SIGKILL, segfault) closed
 * with `code: null` and was reported as success, so demo recording/diff
 * callers branching on `code !== 0` consumed truncated artifacts as valid.
 * Every sibling spawn helper (tools proc, observe record/spawned) maps
 * null → 1; demo-utils was the lone `?? 0`.
 */
import { describe, expect, it } from 'vitest';
import { runCommand } from '../../scripts/lib/demo-utils.js';

describe('demo-utils runCommand', () => {
  it('reports a signal-killed child as failure (code 1), not success', async () => {
    const result = await runCommand(process.execPath, [
      '-e',
      'process.kill(process.pid, "SIGKILL")',
    ]);
    expect(result.code).toBe(1);
    expect(result.error).toBeUndefined();
  });

  it('preserves a normal nonzero exit code', async () => {
    const result = await runCommand(process.execPath, ['-e', 'process.exit(3)']);
    expect(result.code).toBe(3);
  });

  it('reports a spawn failure as code 1 with the error message', async () => {
    const result = await runCommand('senars-no-such-binary-xyz', []);
    expect(result.code).toBe(1);
    expect(result.error).toContain('ENOENT');
  });
});
