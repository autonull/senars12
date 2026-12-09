import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);

/** `senars run --profile agent` warned "no LM configured" whenever WebUI was
 * off — never checking actual availability (embedded discovery included).
 * Spawned regression: warning appears only when no LM is really available. */
async function senarsRun(env: Record<string, string | undefined>): Promise<string> {
  const childEnv = { ...process.env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete childEnv[key];
    else childEnv[key] = value;
  }
  try {
    const { stdout, stderr } = await execFileAsync('pnpm', ['senars', 'run', '--profile', 'agent'], {
      timeout: 120_000,
      env: childEnv,
      input: '',
    });
    return stdout + stderr;
  } catch (error) {
    const e = error as { stdout?: string; stderr?: string };
    return (e.stdout ?? '') + (e.stderr ?? '');
  }
}

describe('senars run --profile agent LM warning (spawned)', () => {
  it('warns with fetch:model guidance when no LM is available', async () => {
    const out = await senarsRun({
      SENARS_DISABLE_MODEL_DISCOVERY: '1',
      LM_LLAMACPP_MODEL: undefined,
      LM_PROVIDER: 'llamacpp-embedded',
    });
    expect(out).toContain('none is available');
    expect(out).toContain('pnpm fetch:model');
  }, 180_000);

  it.skipIf(!existsSync(join(process.cwd(), '.models/Qwen3.5-0.8B-Q4_0.gguf')))(
    'does not warn when the embedded model is available',
    async () => {
    const out = await senarsRun({ SENARS_DISABLE_MODEL_DISCOVERY: undefined });
    expect(out).not.toContain('none is available');
  }, 180_000);
});
