/**
 * Preference prompt settles on every ending (S90 audit). `promptUser`'s
 * promise resolved only from the readline question callback: EOF/close
 * before an answer (non-interactive stdin) left it pending forever, a
 * throwing interface factory/question threw inside a `void import().then`
 * callback — floating as an unhandled rejection while the promise hung.
 * The exchange now settles exactly once: answer (A/B, else SKIP) wins over
 * close, EOF settles SKIP, factory/question failures reject to the caller.
 */
import { promptPreference, type PreferenceReadline } from '@senars/rlfp/PreferenceCollector';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const HUNG = Symbol('hung');

class FakeReadline implements PreferenceReadline {
  promptText: string | undefined;
  answerCallback: ((answer: string) => void) | undefined;
  closed = false;
  #closeListeners: Array<() => void> = [];

  question(prompt: string, callback: (answer: string) => void): void {
    this.promptText = prompt;
    this.answerCallback = callback;
  }

  once(event: 'close', listener: () => void): void {
    this.#closeListeners.push(listener);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const listener of this.#closeListeners) listener();
  }

  answer(text: string): void {
    this.answerCallback?.(text);
  }
}

describe('promptPreference settle', () => {
  it('resolves the normalized choice and closes the interface', async () => {
    const rl = new FakeReadline();
    const pending = promptPreference(() => rl);
    rl.answer(' a ');
    await expect(pending).resolves.toBe('A');
    expect(rl.closed).toBe(true);
    expect(rl.promptText).toContain('prefer');
  });

  it('resolves B and maps any other answer to SKIP', async () => {
    const rlB = new FakeReadline();
    const pendingB = promptPreference(() => rlB);
    rlB.answer('b');
    await expect(pendingB).resolves.toBe('B');

    const rlSkip = new FakeReadline();
    const pendingSkip = promptPreference(() => rlSkip);
    rlSkip.answer('whatever');
    await expect(pendingSkip).resolves.toBe('SKIP');
  });

  it('settles SKIP on EOF/close before an answer instead of hanging', async () => {
    const rl = new FakeReadline();
    const pending = promptPreference(() => rl);
    rl.close();
    const raced = await Promise.race([pending, sleep(200).then(() => HUNG)]);
    expect(raced).toBe('SKIP');
  });

  it('an answer wins over the close it triggers (settle exactly once)', async () => {
    const rl = new FakeReadline();
    const pending = promptPreference(() => rl);
    rl.answer('A');
    await expect(pending).resolves.toBe('A');
    // A late close (or a second answer callback) cannot change the outcome.
    rl.answerCallback?.('B');
    await expect(pending).resolves.toBe('A');
  });

  it('rejects when the interface factory throws', async () => {
    const failure = new Error('no stdin');
    await expect(
      promptPreference(() => {
        throw failure;
      })
    ).rejects.toBe(failure);
  });

  it('rejects when question throws', async () => {
    const failure = new Error('interface closed');
    const rl = new FakeReadline();
    rl.question = () => {
      throw failure;
    };
    await expect(promptPreference(() => rl)).rejects.toBe(failure);
  });
});
