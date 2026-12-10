/**
 * Chat collection logic for the bot.
 */

import type { LMTask } from '@senars/types/llm';
import { makeId } from '@senars/util/id';
import { createLogger } from '@senars/util/logger';
import type { BotRuntime } from './runtime';
import { captureDistillation, narrationKeys } from './runtime';

const logger = createLogger({ scope: 'bot-chat' });

/** Collect chat from agent and stream to stdout. */
export async function collectChat(rt: BotRuntime, input: string, tier: LMTask): Promise<void> {
  const { agent } = rt.wired;
  const { ground, trace } = rt;
  const ctl = new AbortController();
  const onSigint = () => ctl.abort();
  process.once('SIGINT', onSigint);

  try {
    let response = '';
    const reputationKeys = narrationKeys();

    // Bounded turn (TODO17 P3 funnel): agent.chat can stall indefinitely in
    // the reasoning cycle (observed: nar.run reflex generation under load).
    // A silent hang is the worst failure shape — race each step and name the
    // remedy instead (error-legibility standard, §1.7).
    const TURN_STEP_TIMEOUT_MS = 180_000;
    const stream = agent.chat(input, { signal: ctl.signal, tier } as never)[Symbol.asyncIterator]();
    for (;;) {
      const step = await Promise.race([
        stream.next(),
        new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), TURN_STEP_TIMEOUT_MS)),
      ]);
      if (step === 'timeout') {
        ctl.abort();
        void stream.return?.().catch(() => undefined);
        process.stdout.write(
          `\n[chat timed out after ${TURN_STEP_TIMEOUT_MS / 1000}s with no reply — the reasoning cycle did not settle. Remedy: try again, or run .doctor to check LM availability.]\n`
        );
        break;
      }
      if (step.done) break;
      const evt = step.value;
      if (evt.kind === 'text-delta' && evt.text) {
        response += evt.text;
        if (ground.enabled && ground.gate) {
          const ok = await ground.gate(evt.text, reputationKeys);
          process.stdout.write(ok ? evt.text : '[filtered]');
        } else {
          process.stdout.write(evt.text);
        }
      } else if (evt.kind === 'tool-call') {
        process.stdout.write(`\n[tool:${evt.toolName}]\n`);
      } else if (evt.kind === 'error') {
        process.stdout.write(
          `\n[chat error: ${evt.error ?? 'unknown error'} — remedy: run .doctor to check LM availability, then retry]\n`
        );
        break;
      } else if (evt.kind === 'aborted') {
        break;
      }
    }

    // Dialogue capture via macro pipeline (REFACTOR.todo1 Phase A)
    // Trace grading for distillation (opt-in)
    if (trace.enabled && trace.grader && Math.random() < trace.sampleRate) {
      try {
        const grade = await trace.grader({
          correlationId: makeId(),
          narration: response || input,
          toolCalls: [],
        });
        const abstained = grade.groundedness?.abstained ?? false;
        const score = abstained ? grade.contrastiveQuality : grade.groundedness?.score;
        if (score !== undefined && score >= 0.7) {
          await captureDistillation(trace, input, response, score, abstained ? 'ood' : 'in-domain');
        }
      } catch {
        // Ignore trace grading errors
      }
    }
  } finally {
    process.removeListener('SIGINT', onSigint);
    process.stdout.write('\n');
  }
}
