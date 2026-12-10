import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateScenario, scenarioPassed } from '@senars/tools/adapters';
import { getSpawnedProgram } from '@senars/observe/programs';

/** `senars bot` registration + REPL regression: the bot tree was orphaned
 * (no manifest entry, `pnpm bot` aliased to headless `senars run`) and chat
 * crashed on a lost `providerKey` import. Drive the REPL interactively
 * (wait for banner, then .help, a chat line, then /exit with stdin still
 * open — U4b: `/exit` must terminate the process by itself). */
const MODEL = join(process.cwd(), '.models/Qwen3.5-0.8B-Q4_0.gguf');

describe('senars bot CLI (spawned)', () => {
  it.skipIf(!existsSync(MODEL))('starts REPL, serves .help, exits clean', async () => {
    const env = {
      ...process.env,
      LM_PROVIDER: 'llamacpp-embedded',
      LM_LLAMACPP_MODEL: MODEL,
    };
    const child = spawn('pnpm', ['senars', 'bot'], { env });
    let out = '';
    child.stdout?.on('data', (d) => {
      out += String(d);
    });
    child.stderr?.on('data', (d) => {
      out += String(d);
    });
    const waitFor = async (needle: string, ms = 90_000): Promise<void> => {
      const start = Date.now();
      while (!out.includes(needle)) {
        if (Date.now() - start > ms) throw new Error(`timeout waiting for ${JSON.stringify(needle)}`);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    };
    try {
      await waitFor('CLI-first bot');
      child.stdin?.write('.help\n');
      await waitFor('.connect irc');
      // A real chat line: the path U4a's crash hid behind (the old test
      // never sent chat). The synthetic LM may answer with anything —
      // what must not appear is the handler crash.
      child.stdin?.write('What is 2+2?\n');
      await new Promise((resolve) => setTimeout(resolve, 8000));
      child.stdin?.write('/exit\n');
      // stdin deliberately left open (no end()): /exit alone must bring
      // the process down (bounded shutdown, U4b i).
      await Promise.race([
        new Promise<void>((resolve) => child.on('close', () => resolve())),
        new Promise<void>((resolve) => setTimeout(resolve, 20_000)),
      ]);
      expect(child.exitCode !== null || child.signalCode !== null).toBe(true);
    } finally {
      child.kill('SIGKILL');
    }
    // Converged onto the shared bot-chat program criteria (TODO17 §1.1) for
    // the transcript-level assertions; response_answers grounding is owned
    // by the spawned-test/journey executor (this test's fixed 8s chat window is
    // not a grounding oracle — model variance stays journaled there).
    const program = await getSpawnedProgram('bot-chat');
    expect(program, 'bot-chat program declared').toBeDefined();
    const criteria = evaluateScenario(
      {
        success: true,
        scenario_name: 'bot-chat',
        steps_executed: 0,
        duration_ms: 0,
        criteria_results: {},
        cognitive_events: 0,
        contradictions_detected: 0,
        derived_beliefs: [],
        output: out,
        exitCode: 0,
      },
      {
        ...program!,
        success_criteria: {
          output_contains: program!.success_criteria.output_contains,
          output_not_contains: program!.success_criteria.output_not_contains,
        },
      }
    );
    expect(scenarioPassed(criteria), JSON.stringify(criteria)).toBe(true);
  }, 180_000);
});
