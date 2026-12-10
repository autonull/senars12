/**
 * U7 no-model / no-credentials first-run legs (TODO16 P13) — every leg
 * must fail loud with the remedy named, never a stack trace or a silent
 * half-service. Spawned at the CLI layer (unit greens missed these
 * shapes in U1–U4). Ollama legs point OLLAMA_HOST at a closed port so
 * they are hermetic; the serve leg uses a profile that needs LM with
 * no model configured and asserts the warning on stderr before killing
 * the server.
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateScenario, scenarioPassed } from '@senars/tools/adapters';
import { getSpawnedProgram } from '@senars/observe/programs';

const SENARS = join(process.cwd(), 'packages/bin/src/senars.ts');
const CLOSED_OLLAMA = 'http://127.0.0.1:9';

const run = (args: string[], env: Record<string, string> = {}) => {
  const result = spawnSync('pnpm', ['exec', 'tsx', '--tsconfig', 'tsconfig.root.json', SENARS, ...args], {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, ...env },
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
};

describe('U7 — no-model guidance legs', () => {
  it('model pull without ollama names the remedy and exits non-zero', async () => {
    const { status, stdout, stderr } = run(['model', 'pull', 'qwen2.5:7b'], {
      OLLAMA_HOST: CLOSED_OLLAMA,
    });
    expect(status).not.toBe(0);
    // Converged onto the shared program (TODO17 §1.1): the program judges,
    // this test only spawns. Remedy + no-stack-trace are its criteria.
    const program = await getSpawnedProgram('model-pull-no-ollama');
    expect(program, 'model-pull-no-ollama program declared').toBeDefined();
    const criteria = evaluateScenario(
      {
        success: status === 0,
        scenario_name: 'model-pull-no-ollama',
        steps_executed: 0,
        duration_ms: 0,
        criteria_results: {},
        cognitive_events: 0,
        contradictions_detected: 0,
        derived_beliefs: [],
        output: stdout + stderr,
        exitCode: status ?? 1,
      },
      program!
    );
    expect(scenarioPassed(criteria), JSON.stringify(criteria)).toBe(true);
  }, 180_000);

  it('model remove without ollama names the remedy and exits non-zero', () => {
    const { status, stdout, stderr } = run(['model', 'remove', 'qwen2.5:7b', '--yes'], {
      OLLAMA_HOST: CLOSED_OLLAMA,
    });
    const all = stdout + stderr;
    expect(status).not.toBe(0);
    expect(all).toContain('is ollama running');
  }, 180_000);

  it('model list without ollama reports the unreachable remedy', () => {
    const { stdout, stderr } = run(['model', 'list'], { OLLAMA_HOST: CLOSED_OLLAMA });
    const all = stdout + stderr;
    expect(all).toContain('is ollama running');
  }, 180_000);

  it('fetch:model failure names the remedy (offline uri)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'senars-fetch-'));
    const result = spawnSync(
      'pnpm',
      [
        'exec', 'tsx', '--tsconfig', 'tsconfig.root.json', 'scripts/fetch-model.ts',
        '--model=file:///nonexistent/nope.gguf',
      ],
      // cwd stays the repo (pnpm exec needs the workspace); MODELS_DIR is
      // not an env knob, so the fetch lands in the repo .models/ scratch —
      // the failure path writes nothing there.
      { cwd: process.cwd(), encoding: 'utf8', timeout: 60_000, env: process.env }
    );
    void dir;
    const all = (result.stdout ?? '') + (result.stderr ?? '');
    expect(result.status).not.toBe(0);
    expect(all).toContain('Remedy:');
    expect(all).toContain('pnpm fetch:model');
  }, 120_000);

  it('serve http --profile agent without LM warns before serving', async () => {
    const child = spawn(
      'pnpm',
      ['exec', 'tsx', '--tsconfig', 'tsconfig.root.json', SENARS, 'serve', 'http', '--profile', 'agent', '--port', '0'],
      {
        cwd: process.cwd(),
        env: { ...process.env, LM_PROVIDER: 'openai', OPENAI_API_KEY: '' },
      }
    );
    let out = '';
    child.stdout?.on('data', (d) => { out += String(d); });
    child.stderr?.on('data', (d) => { out += String(d); });
    try {
      const started = Date.now();
      while (!out.includes('requires LM but none is available') && Date.now() - started < 120_000) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      expect(out).toContain('requires LM but none is available');
      expect(out).toContain('pnpm fetch:model');
    } finally {
      child.kill('SIGKILL');
    }
  }, 180_000);
});
