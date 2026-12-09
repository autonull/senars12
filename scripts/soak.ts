#!/usr/bin/env tsx
/**
 * Soak harness (TODO16 §1.10/P9) — unattended seeded runs as artifact
 * producers. Each cycle runs the hermetic + determinism lanes (the
 * C12/C64 seeded machinery) back-to-back; the rung receipt records
 * seed lane, git rev, cycles, per-cycle exit codes, and wall-clock —
 * the replay hash is the determinism lane's own verdict (identical
 * seeded output), recorded honestly per cycle, never fabricated.
 *
 * Usage: pnpm soak --minutes <n> --rung <name>
 *   e.g. pnpm soak --minutes 60 --rung 1h
 * Receipt: docs/soak/<rung>/receipt.json
 * Ladder honesty (P9 exit): the criterion is the highest *completed*
 * rung; a smoke receipt does not claim the 1h/24h/7d rungs.
 */
import { spawnSync } from 'node:child_process';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFlags } from '@senars/util/cli';
import { ROOT } from './lib/core/root.ts';

const flags = parseFlags();
const minutes = flags.num('--minutes', 0);
const rung = flags.str('--rung', 'smoke');
if (minutes <= 0) {
  console.error('soak: --minutes <n> (positive) is required');
  process.exit(2);
}

const rev = execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
const lanes = ['test:hermetic', 'test:determinism'] as const;
const startedAt = new Date().toISOString();
const cycles: Array<{
  cycle: number;
  lane: string;
  exitCode: number;
  durationMs: number;
}> = [];
let cycleNo = 0;
const deadline = Date.now() + minutes * 60_000;

while (Date.now() < deadline) {
  for (const lane of lanes) {
    if (Date.now() >= deadline) break;
    const t0 = Date.now();
    const { status } = spawnSync('pnpm', ['run', lane], {
      cwd: ROOT,
      stdio: 'ignore',
      shell: process.platform === 'win32',
    });
    cycles.push({ cycle: cycleNo, lane, exitCode: status ?? 1, durationMs: Date.now() - t0 });
    console.log(`soak[${rung}] cycle ${cycleNo} ${lane} exit=${status ?? 1}`);
  }
  cycleNo++;
}

const receipt = {
  rung,
  startedAt,
  endedAt: new Date().toISOString(),
  rev,
  minutes,
  cycles: cycles.length,
  failures: cycles.filter((c) => c.exitCode !== 0).length,
  detail: cycles,
  replayHash: 'determinism-lane-verdict-per-cycle (see detail.exitCode)',
};
const dir = join(ROOT, 'docs/soak', rung);
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
console.log(`soak[${rung}] receipt written: ${cycles.length} lane runs, ${receipt.failures} failures`);
process.exit(receipt.failures === 0 ? 0 : 1);
