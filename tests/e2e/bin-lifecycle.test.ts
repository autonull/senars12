import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The lane runs one bin's lifecycle per child process (drivers/bin-lifecycle-driver.ts):
// node-llama-cpp generation segfaults inside vitest workers, and a real child is the
// honest shape for bin-lifecycle anyway. Default provider is the embedded llama.cpp
// runtime over a local GGUF (LM_PROVIDER / LM_LLAMACPP_MODEL env wins). The default
// model is gemma-4-E2B, not the 0.8B Qwen: at sampling temperature the 0.8B answers
// a Narsese probe with a generic intro (no 'cat') on roughly 1 of 6 bins per run —
// model variance, not lifecycle failure (verified empirically 2026-12-09).
const root = fileURLToPath(new URL('../..', import.meta.url));

interface BinSpec {
  name: string;
}

const bins: BinSpec[] = [
  { name: 'senars' },
  { name: 'repl' },
  { name: 'bot' },
  { name: 'mcp-server' },
  { name: 'multi-agent' },
  { name: 'multi-agent-demo' },
];

const runDriver = (bin: string): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      ['node_modules/tsx/dist/cli.mjs', 'tests/e2e/drivers/bin-lifecycle-driver.ts'],
      {
        cwd: root,
        timeout: 360_000,
        killSignal: 'SIGKILL',
        env: {
          ...process.env,
          LANE_BIN: bin,
          LM_PROVIDER: process.env.LM_PROVIDER ?? 'llamacpp-embedded',
          LM_LLAMACPP_MODEL: process.env.LM_LLAMACPP_MODEL ?? '.models/gemma-4-E2B_q4_0-it.gguf',
          LM_LLAMACPP_GPU: process.env.LM_LLAMACPP_GPU ?? 'auto',
          EPISODIC_MEMORY_PATH: '.cache/e2e-episodes',
        },
      },
      (error, stdout, stderr) => {
        if (error) reject(new Error(`${stderr || stdout || error.message}`.slice(0, 400)));
        else resolve(String(stdout));
      }
    );
  });

describe('Bin lifecycle E2E (shared createAgentFromEnv substrate)', () => {
  it.each(bins.map((b) => [b.name] as const))(
    'bin "%s" starts healthy, responds to Narsese, and shuts down',
    async (bin) => {
      const stdout = await runDriver(bin);
      expect(stdout).toContain('ok:');
    },
    // execFile budget is 360s; the test timeout must exceed it, not equal it
    // (S64 audit — equal budgets race and lose the driver's error tail).
    420_000
  );
});
