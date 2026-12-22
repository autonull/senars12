import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NAREngine } from '@senars/engine';

describe('NAR kernel cycle execution', () => {
  let engine: NAREngine;

  beforeEach(() => {
    engine = new NAREngine();
  });

  afterEach(async () => {
    await engine.shutdown();
  });

  it('step advances the cycle count by one', async () => {
    await engine.initialize();
    const before = engine.nar.getCycleCount();
    const cycles = await engine.nar.step();
    expect(cycles).toBeGreaterThanOrEqual(0);
    expect(engine.nar.getCycleCount()).toBe(before + 1);
  });

  it('run executes the requested number of steps', async () => {
    await engine.initialize();
    const before = engine.nar.getCycleCount();
    const cycles = await engine.nar.run(3);
    expect(cycles).toBeGreaterThanOrEqual(0);
    expect(engine.nar.getCycleCount()).toBeGreaterThanOrEqual(before + 3);
  });

  it('rewind restores the last checkpointed cycle and reports the reachable state', async () => {
    await engine.initialize();
    // Checkpoints are captured every 10 cycles (default interval); run past one.
    await engine.nar.run(11);
    const before = engine.nar.getCycleCount();
    expect(before).toBeGreaterThanOrEqual(11);

    const report = await engine.nar.rewind(1);
    expect(report.from).toBe(before);
    expect(report.checkpointed).toBe(true);
    expect(report.restored).toBeLessThan(before);
    expect(engine.nar.getCycleCount()).toBe(report.restored);
  });

  it('rewind with no reachable checkpoint reports honestly and keeps the cycle count', async () => {
    await engine.initialize();
    await engine.nar.run(2);
    const before = engine.nar.getCycleCount();

    const report = await engine.nar.rewind(1);
    expect(report.checkpointed).toBe(false);
    expect(report.restored).toBe(before);
    expect(engine.nar.getCycleCount()).toBe(before);
  });
});
