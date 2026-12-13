/**
 * ListenerBag async handlers settle (S88 audit). The bag caught sync
 * throws per listener and logged them, but discarded the returned
 * promise: an `async` handler's rejection floated as an unhandled
 * rejection and crashed the host process — latent today (every shipped
 * registration through Signal/EventBus is sync; the async io handlers
 * bypass Signal.emit by design for exactly this reason), one registration
 * away from a crash. Returned thenables now catch + log at the emit seam;
 * sync throw isolation and once-removal are unchanged.
 */
import { Signal } from '@senars/events/signal';
import { describe, expect, it } from 'vitest';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('listener bag async settle (hermetic)', () => {
  it('an async handler rejection is caught + logged, siblings still run', async () => {
    const signal = new Signal<string>();
    const ran: string[] = [];
    signal.on(async () => {
      throw new Error('async listener boom');
    });
    signal.on((value) => {
      ran.push(value);
    });

    expect(() => signal.emit('x')).not.toThrow();
    await sleep(50); // pre-fix: the discarded rejection is unhandled here
    expect(ran).toEqual(['x']);
  });

  it('an async handler still runs its post-await work (pin)', async () => {
    const signal = new Signal<string>();
    let completed = false;
    signal.on(async () => {
      await sleep(10);
      completed = true;
    });

    signal.emit('x');
    await sleep(50);
    expect(completed).toBe(true);
  });
});
