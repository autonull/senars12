/**
 * Guided setup core (TODO21 area H, Batch 8): detect → remedies / fetch →
 * re-detect, over injected probes. The first-run contract: a clean machine
 * reaches a ready report through `senars setup` alone — never a dead
 * `pnpm fetch:model` remedy, never a hang on EOF stdin.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assessSetup,
  promptYesNo,
  runSetup,
  setupNextSteps,
  type SetupProbes,
} from '@senars/bin/lib/setup';
import { getVersion } from '@senars/bin/lib/cli-utils';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tempDir = (): string => {
  const d = mkdtempSync(join(tmpdir(), 'senars-setup-'));
  dirs.push(d);
  return d;
};

const probes = (over: Partial<SetupProbes> = {}): SetupProbes => ({
  embedded: async () => ({ available: false, detail: 'no GGUF configured or discovered' }),
  llamaServer: async () => false,
  ollama: async () => 'unreachable (is ollama running?)',
  lmAvailable: async () => false,
  provider: () => 'llamacpp-embedded',
  model: () => undefined,
  ...over,
});

describe('assessSetup', () => {
  it('ready when the configured provider answers; next steps name the first question', async () => {
    const report = await assessSetup(
      probes({
        embedded: async () => ({ available: true, detail: 'Model found' }),
        lmAvailable: async () => true,
      })
    );
    expect(report.ready).toBe(true);
    expect(report.remedies).toEqual([]);
    expect(report.nextSteps.join('\n')).toContain('senars bot');
    expect(setupNextSteps().join('\n')).toContain('senars logic');
  });

  it('missing embedded model names the guided fetch remedy, not a dev script', async () => {
    const report = await assessSetup(probes());
    expect(report.ready).toBe(false);
    const remedies = report.remedies.join('\n');
    expect(remedies).toContain('senars setup --fetch');
    expect(remedies).toContain('LM_LLAMACPP_MODEL=');
    expect(remedies).toContain('llama-server');
    expect(remedies).not.toContain('pnpm fetch:model');
  });

  it('embedded present but provider unreachable names the provider fix, no fetch remedy', async () => {
    const report = await assessSetup(
      probes({ embedded: async () => ({ available: true, detail: 'Model found' }) })
    );
    expect(report.ready).toBe(false);
    const remedies = report.remedies.join('\n');
    expect(remedies).toContain('llamacpp-embedded');
    expect(remedies).not.toContain('senars setup --fetch');
  });
});

describe('runSetup', () => {
  it('ready machine: no fetch, exit 0', async () => {
    let fetched = false;
    const result = await runSetup(
      { fetch: true },
      {
        probes: probes({ lmAvailable: async () => true }),
        fetchModels: async () => {
          fetched = true;
          return [];
        },
      }
    );
    expect(result.exitCode).toBe(0);
    expect(fetched).toBe(false);
  });

  it('missing model + --fetch: fetches, re-detects ready, exit 0', async () => {
    let embeddedReady = false;
    const seen: string[] = [];
    const result = await runSetup(
      { fetch: true, model: 'qwen' },
      {
        probes: probes({
          embedded: async () =>
            embeddedReady
              ? { available: true, detail: 'Model found' }
              : { available: false, detail: 'no GGUF' },
          lmAvailable: async () => embeddedReady,
        }),
        fetchModels: async (targets) => {
          embeddedReady = true;
          seen.push(...targets.map((t) => t.fileName));
          return ['/x/Qwen3.5-0.8B-Q4_0.gguf'];
        },
      }
    );
    expect(result.exitCode).toBe(0);
    expect(result.fetched).toEqual(['/x/Qwen3.5-0.8B-Q4_0.gguf']);
    expect(seen).toEqual(['Qwen3.5-0.8B-Q4_0.gguf']);
    expect(result.report.ready).toBe(true);
  });

  it('missing model, declined prompt: remedies only, exit 1, no fetch', async () => {
    const result = await runSetup(
      {},
      {
        probes: probes(),
        prompt: async () => false,
        fetchModels: async () => {
          throw new Error('must not fetch');
        },
      }
    );
    expect(result.exitCode).toBe(1);
    expect(result.fetched).toEqual([]);
    expect(result.report.remedies.join('\n')).toContain('senars setup --fetch');
  });

  it('missing model, no prompt seam (non-TTY): never fetches, exit 1', async () => {
    const result = await runSetup(
      {},
      {
        probes: probes(),
        fetchModels: async () => {
          throw new Error('must not fetch');
        },
      }
    );
    expect(result.exitCode).toBe(1);
    expect(result.fetched).toEqual([]);
  });

  it('fetch failure settles as remedies + fetchError, exit 1', async () => {
    const result = await runSetup(
      { fetch: true },
      {
        probes: probes(),
        fetchModels: async () => {
          throw new Error('network down');
        },
      }
    );
    expect(result.exitCode).toBe(1);
    expect(result.fetchError).toContain('network down');
    expect(result.report.remedies.join('\n')).toContain('senars setup --fetch');
  });
});

describe('promptYesNo (settle-once over injected streams)', () => {
  it('EOF/close before an answer settles false instead of hanging', async () => {
    const input = new PassThrough();
    const answer = promptYesNo('Fetch now? [y/N] ', input, new PassThrough());
    input.end();
    await expect(answer).resolves.toBe(false);
  });

  it('an answered y wins', async () => {
    const input = new PassThrough();
    const answer = promptYesNo('Fetch now? [y/N] ', input, new PassThrough());
    input.write('y\n');
    await expect(answer).resolves.toBe(true);
    input.end();
  });

  it('an answered n settles false', async () => {
    const input = new PassThrough();
    const answer = promptYesNo('Fetch now? [y/N] ', input, new PassThrough());
    input.write('n\n');
    await expect(answer).resolves.toBe(false);
    input.end();
  });
});

describe('getVersion (module-relative, not cwd-relative)', () => {
  it('finds the senars package.json from a nested dir under a foreign cwd package', () => {
    const root = tempDir();
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'senars', version: '9.9.9' }));
    const nested = join(root, 'a', 'b');
    mkdirSync(nested, { recursive: true });
    writeFileSync(
      join(root, 'a', 'package.json'),
      JSON.stringify({ name: '@senars/bin', version: '0.0.0' })
    );
    expect(getVersion(nested)).toBe('9.9.9');
  });

  it('falls back to the nearest non-zero version when no senars package is above', () => {
    const root = tempDir();
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'other', version: '1.2.3' }));
    expect(getVersion(join(root, 'deep'))).toBe('1.2.3');
  });
});
