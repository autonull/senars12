import { describe, expect, it } from 'vitest';
import { createRuntimeInstance } from '../../../src/facade/runtime-instance';
import { NAR } from '../../../src/nar/core';
import { CycleTrace } from '../../../src/proposal/cycle-trace';

/**
 * Instance cycle telemetry (TODO15 §1.5/S3.2, C12): the RuntimeInstance owns
 * the CycleTrace; a NAR built with that trace records its stage regions into
 * the instance (not a private execution copy), and instances never share traces.
 */
describe('instance cycle telemetry', () => {
  it('each instance owns a distinct cycle trace by default', () => {
    const a = createRuntimeInstance();
    const b = createRuntimeInstance();
    expect(a.cycleTrace).toBeInstanceOf(CycleTrace);
    expect(a.cycleTrace).not.toBe(b.cycleTrace);
  });

  it('an injected trace is the instance trace (composition-root sharing)', () => {
    const trace = new CycleTrace();
    const instance = createRuntimeInstance({ cycleTrace: trace });
    expect(instance.cycleTrace).toBe(trace);
  });

  it('a NAR configured with the instance trace records its cycles there', async () => {
    const instance = createRuntimeInstance();
    const nar = new NAR({ cycleTrace: instance.cycleTrace });
    await nar.believe('<a-->b>.');
    await nar.run(1);

    const regions = instance.cycleTrace.regions();
    expect(regions.length).toBeGreaterThan(0);
    expect(regions.some((r) => r.stage === 'reason' && r.phase === 'begin')).toBe(true);
    await nar.dispose?.();
  });
});
