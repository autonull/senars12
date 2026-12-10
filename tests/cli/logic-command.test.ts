import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);

/** CLI-level regression: `senars logic convert` died on `flags.str` (CommonFlags
 * has no such method) and the `--help` examples used fictional syntax. Spawn the
 * real bin so help examples stay executable. */
async function senars(args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync('pnpm', ['senars', 'logic', ...args], {
      timeout: 120_000,
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const e = error as { code?: number; stdout?: string; stderr?: string };
    return { code: e.code ?? 1, stdout: e.stdout ?? '', stderr: e.stderr ?? '' };
  }
}

describe('senars logic CLI (spawned)', () => {
  it('convert --to json parses narsese input', async () => {
    const { code, stdout } = await senars(['convert', 'cat --> animal', '--to', 'json']);
    expect(code).toBe(0);
    expect(stdout).toContain('"ok": true');
    expect(stdout).toContain('cat');
  }, 180_000);

  it('check with a missing file names the remedy (TODO17 P4 error-legibility)', async () => {
    const { code, stdout, stderr } = await senars(['check', 'certificate.json']);
    expect(code).not.toBe(0);
    expect(stdout + stderr).toContain('cannot read certificate file');
    expect(stdout + stderr).toContain('remedy:');
    expect(stdout + stderr).not.toContain('at Object.');
  }, 180_000);

  it('prove runs the --help example program/goal', async () => {
    const { code, stdout } = await senars([
      'prove',
      'parent(john, mary). parent(mary, ann). ancestor(X, Y) :- parent(X, Y). ancestor(X, Y) :- parent(X, Z), ancestor(Z, Y).',
      'ancestor(john, ann)',
    ]);
    expect(code).toBe(0);
    expect(stdout).toContain('"status": "proved"');
  }, 180_000);
});
