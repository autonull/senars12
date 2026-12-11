import { bootstrapStdLib, clearOps, MettaEngine } from '@senars/metta';
import { beforeAll, describe, expect, it } from 'vitest';

describe('MeTTa engine tool invocation', () => {
  let engine: MettaEngine;

  beforeAll(async () => {
    clearOps();
    bootstrapStdLib();
    engine = new MettaEngine();
    await engine.initialize();
  });

  it('evaluates arithmetic expressions', async () => {
    const result = await engine.reason(
      { text: 'metta:(+ 2 3)', source: 'test', timestamp: Date.now(), correlationId: 'test-1' },
      { working: [], episodic: [], semantic: [] }
    );
    expect(result.length).toBeGreaterThanOrEqual(1);
  });

  it('evaluates skill expressions', async () => {
    const result = await engine.reason(
      { text: 'metta:(+ 10 20)', source: 'test', timestamp: Date.now(), correlationId: 'test-2' },
      { working: [], episodic: [], semantic: [] }
    );
    expect(result.length).toBeGreaterThanOrEqual(1);
  });

  it('evaluates arithmetic-shaped prose exactly (N13-S3)', async () => {
    const ctx = { working: [], episodic: [], semantic: [] };
    const reason = (text: string) =>
      engine.reason({ text, source: 'test', timestamp: Date.now(), correlationId: 's3' }, ctx);
    expect((await reason('What is 2+2?'))[0]?.term).toBe('(+ 2 2) = 4');
    expect((await reason('What is 12 * 7?'))[0]?.term).toBe('(* 12 7) = 84');
    expect((await reason('10-4'))[0]?.term).toBe('(- 10 4) = 6');
    expect((await reason('What is -5+3?'))[0]?.term).toBe('(+ -5 3) = -2');
    expect((await reason('0.5+0.25'))[0]?.term).toBe('(+ 0.5 0.25) = 0.75');
  });

  it('non-arithmetic prose yields no derivation', async () => {
    const ctx = { working: [], episodic: [], semantic: [] };
    const reason = (text: string) =>
      engine.reason({ text, source: 'test', timestamp: Date.now(), correlationId: 's3n' }, ctx);
    expect(await reason('hello')).toEqual([]);
    expect(await reason('Find customer 1024.')).toEqual([]);
    expect(await reason('Release on 2026-12-10 please')).toEqual([]);
  });

  it('queries via pattern match', async () => {
    const result = await engine.query('(+ $x $y)');
    expect(Array.isArray(result)).toBe(true);
  });
});
