/**
 * Peer-delegation exchange settles exactly once (S86 audit). `delegate`'s
 * socket exchange floated its result application: a rejecting `nar.input`
 * (or run/ask) escaped the async message handler as an unhandled rejection
 * and left the exchange to the deadline; a clean peer `close` disarmed the
 * deadline without resolving, hanging the exchange forever; a repeat
 * result message re-applied the same derivations. The exchange now settles
 * once — success, named failure, socket error, close, or deadline,
 * whichever wins — and later events are no-ops.
 */
import { delegateOverSocket } from '@senars/agent/create-agent';
import type { DelegationSocket } from '@senars/agent/create-agent';
import { Truth } from '@senars/kernel/truth';
import { describe, expect, it, vi } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const HUNG = Symbol('hung');

class FakeSocket implements DelegationSocket {
  readonly handlers = new Map<string, Array<(_data?: never) => void>>();
  readonly sent: string[] = [];
  closed = false;
  on(event: string, listener: (...args: never[]) => void): unknown {
    const list = this.handlers.get(event) ?? [];
    list.push(listener);
    this.handlers.set(event, list);
    return this;
  }
  emit(event: string, ...args: unknown[]): void {
    for (const handler of this.handlers.get(event) ?? []) {
      void (handler as (...a: unknown[]) => unknown)(...args);
    }
  }
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
  }
}

const successMessage = (terms: string[]): Buffer =>
  Buffer.from(
    JSON.stringify({
      type: 'cognitive-delegation-result',
      result: { success: true, resultNarsese: terms },
    })
  );

const fakeNar = (input: () => Promise<unknown> = async () => undefined) => ({
  input: vi.fn(input),
  run: vi.fn(async () => undefined),
  ask: vi.fn(async () => ({ truth: Truth.create(0.9, 0.8) })),
});

const exchange = (
  socket: FakeSocket,
  nar: ReturnType<typeof fakeNar> | undefined,
  timeoutMs = 300
) =>
  delegateOverSocket(
    socket,
    { taskId: 't1', taskType: 'rule-1', term: '(x --> y)', callbackEndpoint: 'ws://peer:8765' },
    { term: '(x --> y)' },
    nar as never,
    timeoutMs
  );

const settleOutcome = async <T>(promise: Promise<T>): Promise<T | symbol> =>
  Promise.race([promise, sleep(600).then(() => HUNG)]);

describe('delegation exchange settle (hermetic)', () => {
  it('sends the delegation on open and resolves the grounded answer', async () => {
    const socket = new FakeSocket();
    const nar = fakeNar();
    const outcome = exchange(socket, nar);
    socket.emit('open');
    expect(JSON.parse(socket.sent[0]!)).toMatchObject({
      type: 'cognitive-delegation',
      delegation: { taskId: 't1', taskType: 'rule-1', narseseContext: '(x --> y)' },
    });
    socket.emit('message', successMessage(['(a --> b)']));
    const result = await outcome;
    expect(result.error).toBeUndefined();
    expect(result.truth).toBeDefined();
    expect(nar.input).toHaveBeenCalledWith('(a --> b)', 'belief', expect.anything());
  });

  it('a rejecting nar.input settles as a named failure, not a float + deadline', async () => {
    const socket = new FakeSocket();
    const nar = fakeNar(async () => {
      throw new Error('input boom');
    });
    const outcome = exchange(socket, nar);
    socket.emit('open');
    socket.emit('message', successMessage(['(a --> b)']));
    const result = await settleOutcome(outcome);
    expect(result).not.toBe(HUNG);
    expect((result as { error?: string }).error).toContain('input boom');
  });

  it('a clean peer close settles as a named failure instead of hanging', async () => {
    const socket = new FakeSocket();
    const outcome = exchange(socket, fakeNar(), 5000);
    socket.emit('open');
    socket.emit('close');
    const result = await settleOutcome(outcome);
    expect(result).not.toBe(HUNG);
    expect((result as { error?: string }).error).toContain('closed');
  });

  it('a repeat result message does not re-apply derivations', async () => {
    const socket = new FakeSocket();
    const nar = fakeNar();
    const outcome = exchange(socket, nar);
    socket.emit('open');
    socket.emit('message', successMessage(['(a --> b)']));
    socket.emit('message', successMessage(['(a --> b)']));
    await outcome;
    expect(nar.input).toHaveBeenCalledTimes(1);
  });

  it('socket error and deadline settle as named failures (pins)', async () => {
    const errorSocket = new FakeSocket();
    const errorOutcome = exchange(errorSocket, fakeNar());
    errorSocket.emit('error', new Error('conn refused'));
    expect((await errorOutcome).error).toContain('WebSocket error');

    const slowSocket = new FakeSocket();
    const slowOutcome = exchange(slowSocket, fakeNar(), 30);
    slowSocket.emit('open');
    expect((await slowOutcome).error).toBe('Delegation timeout');
    expect(slowSocket.closed).toBe(true);
  });
});
