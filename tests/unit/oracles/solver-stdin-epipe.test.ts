/**
 * Solver engines (z3/clingo) survive stdin EPIPE (S73 audit) — the oracle
 * sibling of the spawned-driver stdin settle (S72, Batch 40). Both engines
 * write the whole solver input to the child's stdin with no 'error'
 * listener on the stdin stream: a solver binary that exits before
 * consuming it (crash-on-startup — e.g. bad args/env) leaves the pending
 * flush to fail EPIPE, and the unhandled stream error crashes the host
 * process instead of settling through the engines' close handler with the
 * real exit code. The 1MB input exceeds the pipe buffer so the write is
 * still in flight when the fake solver dies — small inputs fit the buffer
 * and mask the defect (generated SMT/ASP inputs routinely exceed it).
 * Hermetic: the "solver" is a fake executable that exits 3 immediately.
 */
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ClingoOracle } from '@senars/oracles/engines/clingo';
import { Z3Oracle } from '@senars/oracles/engines/z3';
import { describe, expect, it } from 'vitest';

const fakeSolver = async (dir: string): Promise<string> => {
  const fake = join(dir, 'fake-solver');
  await writeFile(fake, '#!/usr/bin/env node\nprocess.exit(3);\n');
  await chmod(fake, 0o755);
  return fake;
};

describe('solver engines stdin settle (hermetic)', () => {
  it('z3 oracle survives stdin EPIPE when the solver exits before consuming its input (S73 audit)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'senars-z3-epipe-'));
    try {
      const oracle = new Z3Oracle({ operation: 'engine.z3', z3Path: await fakeSolver(dir) });
      const out = await oracle.call({
        operation: 'engine.z3',
        args: ['x'.repeat(1_000_000)],
      });
      expect(out.value.exitCode, 'real solver exit code survives the stdin EPIPE').toBe(3);
      expect(out.meta.error).toBeUndefined();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('clingo oracle survives stdin EPIPE when the solver exits before consuming its input (S73 audit)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'senars-clingo-epipe-'));
    try {
      const oracle = new ClingoOracle({
        operation: 'engine.clingo',
        clingoPath: await fakeSolver(dir),
      });
      const out = await oracle.call({
        operation: 'engine.clingo',
        args: ['x'.repeat(1_000_000)],
      });
      expect(out.value.exitCode, 'real solver exit code survives the stdin EPIPE').toBe(3);
      expect(out.meta.error).toBeUndefined();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 90_000);
});
