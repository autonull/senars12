/**
 * TODO17 P4 funnel — help-examples audit legs. `doctor status --verbose`,
 * `doctor report --full`, and `memory export` are all `--help` examples that
 * crashed at runtime (LM_TASKS imported from the wrong root; nar.concepts
 * dereferenced on a NAR that exposes nar.memory). Spawned so the examples
 * stay executable.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);

async function senars(args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync('pnpm', ['senars', ...args], { timeout: 180_000 });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const e = error as { code?: number; stdout?: string; stderr?: string };
    return { code: e.code ?? 1, stdout: e.stdout ?? '', stderr: e.stderr ?? '' };
  }
}

describe('doctor/memory help examples (spawned)', () => {
  it('doctor status --verbose exits clean', async () => {
    const { code, stdout, stderr } = await senars(['doctor', 'status', '--verbose']);
    expect(code, stdout + stderr).toBe(0);
  }, 240_000);

  it('doctor report --full exits clean', async () => {
    const { code, stdout, stderr } = await senars(['doctor', 'report', '--full']);
    expect(code, stdout + stderr).toBe(0);
    expect(stdout + stderr).toContain('concepts');
  }, 240_000);

  it('memory export exits clean', async () => {
    const { code, stdout, stderr } = await senars(['memory', 'export']);
    expect(code, stdout + stderr).toBe(0);
  }, 240_000);
});
