import { describe, expect, it } from 'vitest';
import { NAR } from '../../../src/nar/core';

/**
 * Drives default-on (TODO15 §1.3/S4.4): a NAR built with no drives config
 * still owns a live DriveManager whose states the cycle stimulates — drives
 * are part of the default loop, not an opt-in extra.
 */
describe('drives default-on', () => {
  it('NAR owns a drive manager with live states after cycles run', async () => {
    const nar = new NAR();
    const manager = nar.getDriveManager();
    expect(manager).toBeDefined();
    expect(manager!.getAllStates().length).toBeGreaterThan(0);

    await nar.believe('<a-->b>.');
    await nar.run(2);
    const states = manager!.getAllStates();
    expect(states.every((s) => typeof s.currentIntensity === 'number')).toBe(true);
    await nar.dispose?.();
  });
});
