import { spawn, type ChildProcess } from 'node:child_process';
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
const MODEL = join(process.cwd(), '.models/gemma-4-E2B_q4_0-it.gguf');

/** A bot reply block: a content line that is not a timestamped log line, a
 * node runtime warning, a bracketed diagnostic, or the prompt itself.
 * Answer length varies by model/run — the bot-chat program contract expects
 * as little as `4` — so presence, not word count, is the signal. */
function hasReplyLine(text: string): boolean {
  return text.split('\n').some((raw) => {
    const line = raw.trim().replace(/^senars>\s*/, '');
    return (
      line.length > 0 &&
      !/^\d{4}-\d{2}-\d{2}T/.test(line) &&
      !line.startsWith('(') &&
      !line.startsWith('[')
    );
  });
}

/**
 * Poll `pred` until true or the deadline passes. Budgets in this file are
 * sized for whole-suite load (embedded generation sharing 16 cores with
 * parallel live files; S55 strike): every wait's deadline must sum inside
 * its test timeout with slack, or vitest kills the test mid-wait with an
 * opaque timeout instead of the wait's own tail diagnostic (S63).
 */
async function waitUntil(
  pred: () => boolean,
  ms: number,
  fail: () => Error,
): Promise<void> {
  const start = Date.now();
  while (!pred()) {
    if (Date.now() - start > ms) throw fail();
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

const waitForOutput = (getOut: () => string, needle: string, ms = 90_000): Promise<void> =>
  waitUntil(
    () => getOut().includes(needle),
    ms,
    () =>
      new Error(
        `timeout waiting for ${JSON.stringify(needle)}; output tail:\n${getOut().slice(-2000)}`,
      ),
  );

/** True when the child exited (any code/signal) within `ms`. */
const waitForClose = (child: ChildProcess, ms: number): Promise<boolean> =>
  waitUntil(
    () => child.exitCode !== null || child.signalCode !== null,
    ms,
    () => new Error('child did not close'),
  )
    .then(() => true)
    .catch(() => false);

const spawnBot = (extraEnv: Record<string, string | undefined>) => {
  const child = spawn('pnpm', ['senars', 'bot'], { env: { ...process.env, ...extraEnv } });
  let out = '';
  child.stdout?.on('data', (d) => {
    out += String(d);
  });
  child.stderr?.on('data', (d) => {
    out += String(d);
  });
  return { child, getOut: () => out };
};

describe('senars bot CLI (spawned)', () => {
  it.skipIf(!existsSync(MODEL))('starts REPL, serves .help, exits clean', async () => {
    const { child, getOut } = spawnBot({
      LM_PROVIDER: 'llamacpp-embedded',
      LM_LLAMACPP_MODEL: MODEL,
    });
    try {
      await waitForOutput(getOut, 'CLI-first bot');
      child.stdin?.write('.help\n');
      await waitForOutput(getOut, '.connect irc');
      // A real chat line: the path U4a's crash hid behind (the old test
      // never sent chat). The synthetic LM may answer with anything —
      // what must not appear is the handler crash.
      const beforeChat = getOut().length;
      child.stdin?.write('What is 2+2?\n');
      // Lines process serially (R1 queue fix): /exit queues behind the chat
      // reply, so wait for reply text instead of a fixed window. (The old
      // fixed 8s sleep passed only because /exit raced ahead and killed the
      // still-running generation.) Reply phrasing varies by model, so the
      // signal is structural: a non-log prose line emitted after the send.
      await waitUntil(
        () => hasReplyLine(getOut().slice(beforeChat)),
        240_000,
        () =>
          new Error(
            `timeout waiting for chat completion; output after send:\n${getOut().slice(beforeChat).slice(-2000)}`,
          ),
      );
      child.stdin?.write('/exit\n');
      // stdin deliberately left open (no end()): /exit alone must bring
      // the process down (bounded shutdown, U4b i). The reply may still be
      // streaming when /exit queues behind it — give the bounded turn room.
      const closed = await waitForClose(child, 120_000);
      expect(closed, getOut().slice(-2000)).toBe(true);
    } finally {
      child.kill('SIGKILL');
    }
    const out = getOut();
    // Egress rejection is model-variance dependent, but its contract is not:
    // when the bracket note appears, the grounded fallback it announces must
    // actually stream after it (TODO18 R2; unit-proven in agent-phases).
    const egressAt = out.indexOf('[egress gate rejected narration');
    if (egressAt !== -1) {
      expect(out.slice(egressAt), 'grounded fallback streamed after egress rejection').toMatch(
        /Derivations:|No grounded derivations available\./,
      );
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
      },
    );
    expect(scenarioPassed(criteria), JSON.stringify(criteria)).toBe(true);
    // Worst-case waits above sum to 90+90+240+120=540s; the timeout must
    // exceed that sum (it was 300s — vitest could kill mid-wait, S63).
  }, 600_000);

  it('blind-piped chat line is processed before /exit (stdin queue serializes)', async () => {
    // R1 first-run defect: `printf 'question\n/exit\n' | senars bot` dropped
    // the question — /exit raced through the command queue and quit while
    // chat handling was still in flight. Lines must process in order.
    const { child, getOut } = spawnBot({
      SENARS_DISABLE_MODEL_DISCOVERY: '1',
      LM_PROVIDER: 'llamacpp-embedded',
    });
    try {
      // Wait for the banner (REPL attached), then deliver both lines at
      // once: EOF-before-attach is the separate U4b iii loss path.
      await waitForOutput(getOut, 'CLI-first bot', 90_000);
      child.stdin?.end('What is 2+2?\n/exit\n');
      const closed = await waitForClose(child, 240_000);
      expect(closed, getOut().slice(-2000)).toBe(true);
      expect(child.exitCode, getOut().slice(-2000)).toBe(0);
      // A reply block must land between Bot-ready and Goodbye — pre-fix,
      // Goodbye won the race and no reply ever surfaced. (Structural, not
      // phrasing needles: answer wording varies by run.)
      const out = getOut();
      const readyAt = out.lastIndexOf('Bot ready');
      const goodbyeAt = out.indexOf('Goodbye!');
      expect(readyAt, out.slice(-2000)).toBeGreaterThan(-1);
      expect(goodbyeAt, out.slice(-2000)).toBeGreaterThan(readyAt);
      expect(hasReplyLine(out.slice(readyAt, goodbyeAt)), out.slice(-2000)).toBe(true);
    } finally {
      child.kill('SIGKILL');
    }
    // Worst-case waits sum to 90+240=330s (was 60+120 inside a 180s timeout).
  }, 360_000);
});
