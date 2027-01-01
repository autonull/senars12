// @vitest-environment node
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { createOracleService } from '../../src/server/oracle-service';
import { createServerProtocolCatalog } from '../../src/server/protocol-server';
import { PROTOCOL_SPECS } from '../../src/client/core/protocol-defs';
import { startUI } from '../../src/server/index';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';

const waitFor = async (predicate: () => boolean, timeoutMs = 10_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for condition');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const connect = async (port: number) => {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const frames: Record<string, any>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return { ws, frames };
};

describe('P1 oracle engine gateway', () => {
  const service = createOracleService({ cacheTtlMs: 0 });

  it('probes every engine with honest status and spec metadata', async () => {
    const catalog = await service.engines();
    expect(catalog.engines.map((entry) => entry.engine).sort()).toEqual([
      'engine.clingo',
      'engine.custom',
      'engine.metta',
      'engine.minisat',
      'engine.tau-prolog',
      'engine.z3',
    ]);
    for (const entry of catalog.engines) {
      expect(['available', 'unavailable', 'misconfigured', 'offline']).toContain(entry.status);
      expect(entry.available).toBe(entry.status === 'available');
      if (!entry.available) expect(entry.reason).toBeTruthy();
      expect(entry.provider).toBeTruthy();
    }
    const custom = catalog.engines.find((entry) => entry.engine === 'engine.custom');
    expect(custom?.available).toBe(false);
    expect(custom?.reason).toContain('No custom oracle adapter');

    const z3 = catalog.engines.find((entry) => entry.engine === 'engine.z3');
    expect(z3?.specs.some((spec) => spec.provider === 'z3' && spec.offlineCapable === true)).toBe(true);
    expect(z3?.specs.some((spec) => spec.maxLatencyMs === 30_000)).toBe(true);

    const mettaOp = catalog.operations.find((op) => op.operation === 'engine.metta');
    expect(mettaOp?.runnable).toBe(true);
    expect(mettaOp?.engine).toBe('engine.metta');
    const lmOp = catalog.operations.find((op) => op.operation === 'lm.generateText');
    expect(lmOp?.runnable).toBe(false);
  });

  it('runs real bounded engines and refuses unavailable engines or bad limits', async () => {
    const metta = await service.run({
      id: 'm1',
      engine: 'engine.metta',
      input: '(+ 2 3)',
      limits: { maxSteps: 100, timeoutMs: 5000 },
    });
    expect(metta.ok).toBe(true);
    expect(metta.id).toBe('m1');
    expect(metta.provider).toBe('metta');
    expect(metta.limits).toEqual({ maxSteps: 100, timeoutMs: 5000 });
    expect(metta.output).toContain('"value": "5"');

    const tau = await service.run({
      engine: 'engine.tau-prolog',
      input: 'parent(john, mary).',
      query: 'parent(john, X).',
      limits: { maxSolutions: 2, timeoutMs: 5000 },
    });
    expect(tau.ok).toBe(true);
    expect(tau.output).toContain('"X": "mary"');

    const unavailable = await service.run({ engine: 'engine.custom', input: 'x' });
    expect(unavailable.ok).toBe(false);
    expect(unavailable.error?.code).toBe('engine_unavailable');

    const badLimit = await service.run({
      engine: 'engine.metta',
      input: '(+ 1 1)',
      limits: { timeoutMs: 0 },
    });
    expect(badLimit.error?.code).toBe('invalid_limits');

    const overLimit = await service.run({
      engine: 'engine.metta',
      input: '(+ 1 1)',
      limits: { maxSteps: 100_000 },
    });
    expect(overLimit.error?.code).toBe('limit_exceeded');

    const missingQuery = await service.run({
      engine: 'engine.tau-prolog',
      input: 'parent(john, mary).',
    });
    expect(missingQuery.error?.code).toBe('invalid_input');
  });

  it('registers oracle frames with directions and server handlers', () => {
    const catalog = createServerProtocolCatalog();
    for (const type of ['oracle.engines', 'oracle.run'] as const) {
      expect(PROTOCOL_SPECS[type]?.direction, type).toBe('toServer');
      expect(catalog.get(type as never)?.handleServer, type).toBeTypeOf('function');
    }
    expect(PROTOCOL_SPECS['oracle.enginesListed']?.direction).toBe('toClient');
    expect(PROTOCOL_SPECS['oracle.result']?.direction).toBe('toClient');
    for (const [id, spec] of Object.entries(PROTOCOL_SPECS)) {
      if (spec.direction !== 'toServer') continue;
      expect(catalog.get(id as never)?.handleServer, id).toBeTypeOf('function');
    }
  });

  it('serves oracle.* over the real websocket', async () => {
    const server = await startUI(undefined, {
      port: 0,
      backends: [createAdaptiveBackend()],
      activeBackendId: 'adaptive',
    });
    try {
      const { ws, frames } = await connect(server.address().port);
      ws.send(JSON.stringify({ type: 'oracle.engines' }));
      ws.send(JSON.stringify({ type: 'oracle.run', id: 'ws-1', engine: 'engine.metta', input: '(+ 2 3)' }));
      ws.send(JSON.stringify({ type: 'oracle.run', id: 'ws-2', engine: 'engine.custom', input: 'x' }));
      await waitFor(
        () =>
          frames.some((frame) => frame.type === 'oracle.enginesListed') &&
          frames.filter((frame) => frame.type === 'oracle.result').length >= 2
      );
      const listed = frames.find((frame) => frame.type === 'oracle.enginesListed');
      expect(listed?.engines).toHaveLength(6);
      expect(listed?.operations.length).toBeGreaterThan(10);
      const results = frames.filter((frame) => frame.type === 'oracle.result');
      expect(results.find((frame) => frame.id === 'ws-1')?.ok).toBe(true);
      expect(results.find((frame) => frame.id === 'ws-1')?.output).toContain('"value": "5"');
      expect(results.find((frame) => frame.id === 'ws-2')?.error?.code).toBe('engine_unavailable');
      ws.close();
    } finally {
      await server.close();
    }
  });
});
