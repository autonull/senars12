/**
 * Surface REPL readline adapter (TODO21 area F, rolling in the §2-C/EOF
 * latent): `runREPL` breaks on an `EOF` rejection the old resolve-only
 * adapter could never produce, so closed stdin hung the loop forever.
 * The adapter now rejects `EOF` on close, exactly once.
 */
import {
  adaptReadline,
  createREPL,
  runREPL,
  type ReadlineInterface,
  type ReadlineLike,
} from '@senars/surface/cli/repl';
import { describe, expect, it } from 'vitest';

class FakeReadline implements ReadlineLike {
  private callback: ((answer: string) => void) | undefined;
  private closeListeners: Array<() => void> = [];
  closed = false;

  question(_prompt: string, callback: (answer: string) => void): void {
    this.callback = callback;
  }

  answer(line: string): void {
    const cb = this.callback;
    this.callback = undefined;
    cb?.(line);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const fn of this.closeListeners) fn();
  }

  on(event: 'close', listener: () => void): void {
    if (event === 'close') this.closeListeners.push(listener);
  }
}

describe('surface repl adapter EOF contract', () => {
  it('resolves a pending question with the answer', async () => {
    const rl = new FakeReadline();
    const iface = adaptReadline(rl);
    const pending = iface.question('> ');
    rl.answer('banana');
    await expect(pending).resolves.toBe('banana');
  });

  it('rejects EOF when the stream closes with a question pending', async () => {
    const rl = new FakeReadline();
    const iface = adaptReadline(rl);
    const pending = iface.question('> ');
    rl.close();
    await expect(pending).rejects.toThrow('EOF');
  });

  it('rejects EOF immediately for a question asked after close', async () => {
    const rl = new FakeReadline();
    const iface = adaptReadline(rl);
    rl.close();
    await expect(iface.question('> ')).rejects.toThrow('EOF');
  });

  it('settles exactly once: close after an answer does not reject it', async () => {
    const rl = new FakeReadline();
    const iface = adaptReadline(rl);
    const pending = iface.question('> ');
    rl.answer('ananab');
    rl.close();
    await expect(pending).resolves.toBe('ananab');
  });

  it('runREPL ends on EOF instead of hanging (real readline shape)', async () => {
    const rl = new FakeReadline();
    const iface: ReadlineInterface = adaptReadline(rl);
    const app = {
      name: 'stub',
      version: '0',
      commands: new Map(),
      config: { name: 'stub', version: '0' },
    } as never;
    const done = runREPL(createREPL(app), iface);
    rl.answer('.help');
    await Promise.resolve();
    rl.close();
    await expect(done).resolves.toBeUndefined();
  });
});
