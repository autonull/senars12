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

/** A bot reply block: a prose line that is not a timestamped log line or a
 * node runtime warning. Answer phrasing varies by model/run; block presence
 * does not. */
function hasReplyLine(text: string): boolean {
  return text
    .split('\n')
    .some(
      (line) =>
        line.trim().split(/\s+/).length >= 4 &&
        !/^\d{4}-\d{2}-\d{2}T/.test(line.trim()) &&
        !line.trim().startsWith('(')
    );
}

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
      const beforeChat = out.length;
      child.stdin?.write('What is 2+2?\n');
      // Lines process serially (R1 queue fix): /exit queues behind the chat
      // reply, so wait for reply text instead of a fixed window. (The old
      // fixed 8s sleep passed only because /exit raced ahead and killed the
      // still-running generation.) Reply phrasing varies by model, so the
      // signal is structural: a non-log prose line emitted after the send.
      const doneStart = Date.now();
      while (!hasReplyLine(out.slice(beforeChat))) {
        if (Date.now() - doneStart > 240_000) throw new Error('timeout waiting for chat completion');
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      child.stdin?.write('/exit\n');
      // stdin deliberately left open (no end()): /exit alone must bring
      // the process down (bounded shutdown, U4b i). The reply may still be
      // streaming when /exit queues behind it — give the bounded turn room.
      await Promise.race([
        new Promise<void>((resolve) => child.on('close', () => resolve())),
        new Promise<void>((resolve) => setTimeout(resolve, 60_000)),
      ]);
      expect(child.exitCode !== null || child.signalCode !== null).toBe(true);
    } finally {
      child.kill('SIGKILL');
    }
    // Converged onto the shared bot-chat program criteria (TODO17 §1.1) for
    // the transcript-level assertions; response_answers grounding is owned
    // by the spawned-test/journey executor (this test's completion wait is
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
  }, 300_000);

  it('blind-piped chat line is processed before /exit (stdin queue serializes)', async () => {
    // R1 first-run defect: `printf 'question\n/exit\n' | senars bot` dropped
    // the question — /exit raced through the command queue and quit while
    // chat handling was still in flight. Lines must process in order.
    const env = {
      ...process.env,
      SENARS_DISABLE_MODEL_DISCOVERY: '1',
      LM_PROVIDER: 'llamacpp-embedded',
    };
    const child = spawn('pnpm', ['senars', 'bot'], { env });
    let out = '';
    child.stdout?.on('data', (d) => {
      out += String(d);
    });
    child.stderr?.on('data', (d) => {
      out += String(d);
    });
    try {
      // Wait for the banner (REPL attached), then deliver both lines at
      // once: EOF-before-attach is the separate U4b iii loss path.
      const bannerStart = Date.now();
      while (!out.includes('CLI-first bot')) {
        if (Date.now() - bannerStart > 60_000) throw new Error('timeout waiting for banner');
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      child.stdin?.end('What is 2+2?\n/exit\n');
      await Promise.race([
        new Promise<void>((resolve) => child.on('close', () => resolve())),
        new Promise<void>((resolve) => setTimeout(resolve, 120_000)),
      ]);
      expect(child.exitCode).toBe(0);
      // A reply block must land between Bot-ready and Goodbye — pre-fix,
      // Goodbye won the race and no reply ever surfaced. (Structural, not
      // phrasing needles: answer wording varies by run.)
      const readyAt = out.lastIndexOf('Bot ready');
      const goodbyeAt = out.indexOf('Goodbye!');
      expect(readyAt, out.slice(-2000)).toBeGreaterThan(-1);
      expect(goodbyeAt).toBeGreaterThan(readyAt);
      expect(hasReplyLine(out.slice(readyAt, goodbyeAt)), out.slice(-2000)).toBe(true);
    } finally {
      child.kill('SIGKILL');
    }
  }, 180_000);
});
