// @vitest-environment node
import { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { createLogicService } from '../../src/server/logic-service';
import { createServerProtocolCatalog } from '../../src/server/protocol-server';
import { PROTOCOL_SPECS } from '../../src/client/core/protocol-defs';
import { startUI } from '../../src/server/index';
import { createAdaptiveBackend } from '../../src/server/backends/adaptive';

const PROGRAM =
  'parent(john, mary). parent(mary, ann). ancestor(X, Y) :- parent(X, Y). ancestor(X, Y) :- parent(X, Z), ancestor(Z, Y).';
const FORMULA = JSON.stringify({ predicate: 'P', args: [], negated: false });

const waitFor = async (predicate: () => boolean, timeoutMs = 5000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('timed out waiting for condition');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const connect = async (port: number) => {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const frames: Record<string, unknown>[] = [];
  ws.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  return { ws, frames };
};

describe('P0 deterministic logic service', () => {
  const service = createLogicService();

  it('proves a goal, emits a re-checkable certificate and refuses tampering', async () => {
    const proved = await service.run({
      operation: 'prove',
      id: 'p1',
      program: PROGRAM,
      goal: 'ancestor(john, ann)',
      limits: { maxDepth: 50, maxSolutions: 10 },
    });
    expect(proved.ok).toBe(true);
    expect(proved.id).toBe('p1');
    expect(proved.verdict?.status).toBe('proved');
    expect(proved.limits).toEqual({ maxDepth: 50, maxSolutions: 10 });
    if (proved.verdict?.status !== 'proved') return;

    const certificate = JSON.stringify(proved.verdict.certificate);
    const checked = await service.run({ operation: 'check', certificate });
    expect(checked.ok).toBe(true);
    expect(checked.verdict?.status).toBe('proved');

    const tampered = JSON.stringify({
      ...(proved.verdict.certificate as Record<string, unknown>),
      theorem: { predicate: 'ancestor', args: [], negated: false },
    });
    const refused = await service.run({ operation: 'check', certificate: tampered });
    expect(refused.ok).toBe(false);
    expect(refused.verdict?.status).toBe('unknown');
  });

  it('reports unknown when a goal does not follow', async () => {
    const result = await service.run({
      operation: 'prove',
      program: PROGRAM,
      goal: 'ancestor(john, bob)',
    });
    expect(result.ok).toBe(false);
    expect(result.verdict?.status).toBe('unknown');
    expect(result.error).toBeUndefined();
  });

  it('finds models and countermodels with serialisable tuples', async () => {
    const model = await service.run({ operation: 'model', formula: FORMULA });
    expect(model.ok).toBe(true);
    const parsed = JSON.parse(model.output ?? '{}') as { domain: string[]; interpretation: Record<string, string[][]> };
    expect(parsed.domain).toEqual(['c0']);
    expect(parsed.interpretation).toBeTypeOf('object');

    const counter = await service.run({ operation: 'counterexample', formula: FORMULA });
    expect(counter.ok).toBe(true);
    expect(counter.verdict?.status).toBe('refuted');
    if (counter.verdict?.status !== 'refuted') return;
    expect(counter.verdict.countermodel).toMatchObject({ domain: ['c0'], interpretation: {} });
  });

  it('converts between notations and returns structured errors for invalid input', async () => {
    const json = await service.run({ operation: 'convert', input: 'cat --> animal', to: 'json' });
    expect(json.ok).toBe(true);
    const back = await service.run({ operation: 'convert', input: json.output ?? '', to: 'narsese' });
    expect(back.output).toBe('cat --> animal');

    const invalidConvert = await service.run({ operation: 'convert', input: 'not a term', to: 'json' });
    expect(invalidConvert.ok).toBe(false);
    expect(invalidConvert.error?.code).toBe('invalid_input');

    const invalidFormula = await service.run({ operation: 'model', formula: '{bad json' });
    expect(invalidFormula.error?.code).toBe('invalid_formula');

    const invalidProgram = await service.run({ operation: 'prove', program: 'not valid', goal: 'p' });
    expect(invalidProgram.error?.code).toBe('invalid_input');
  });

  it('enforces explicit bounds and honest unavailable engines', async () => {
    const zero = await service.run({ operation: 'prove', program: PROGRAM, goal: 'ancestor(john, ann)', limits: { maxDepth: 0 } });
    expect(zero.error?.code).toBe('invalid_limits');
    const over = await service.run({ operation: 'prove', program: PROGRAM, goal: 'ancestor(john, ann)', limits: { maxDepth: 1_000_000 } });
    expect(over.error?.code).toBe('limit_exceeded');
    const engine = await service.run({ operation: 'prove', engine: 'engine.z3', program: PROGRAM, goal: 'ancestor(john, ann)' });
    expect(engine.error?.code).toBe('engine_unavailable');

    const health = service.engines();
    expect(health.find((item) => item.engine === 'axiomatic')?.available).toBe(true);
    expect(health.find((item) => item.engine === 'engine.z3')?.status).toBe('unavailable');
    expect(health.find((item) => item.engine === 'engine.z3')?.reason).toBeTruthy();
  });

  it('registers logic frames with directions and server handlers', () => {
    const catalog = createServerProtocolCatalog();
    for (const type of [
      'logic.engines',
      'logic.prove',
      'logic.model',
      'logic.counterexample',
      'logic.check',
      'logic.convert',
    ] as const) {
      expect(PROTOCOL_SPECS[type]?.direction, type).toBe('toServer');
      expect(catalog.get(type as never)?.handleServer, type).toBeTypeOf('function');
    }
    expect(PROTOCOL_SPECS['logic.result']?.direction).toBe('toClient');
    expect(PROTOCOL_SPECS['logic.enginesListed']?.direction).toBe('toClient');
  });

  it('serves logic.* over the real websocket', async () => {
    const server = await startUI(undefined, {
      port: 0,
      backends: [createAdaptiveBackend()],
      activeBackendId: 'adaptive',
    });
    try {
      const { ws, frames } = await connect(server.address().port);
      ws.send(JSON.stringify({ type: 'logic.engines' }));
      ws.send(JSON.stringify({ type: 'logic.prove', id: 'ws-1', program: PROGRAM, goal: 'ancestor(john, ann)' }));
      ws.send(JSON.stringify({ type: 'logic.model', id: 'ws-2', formula: FORMULA }));
      ws.send(JSON.stringify({ type: 'logic.convert', id: 'ws-3', input: 'parent(john, X)', to: 'prolog' }));
      await waitFor(() =>
        ['logic.enginesListed', 'logic.result'].every((type) => frames.some((frame) => frame.type === type)) &&
        frames.filter((frame) => frame.type === 'logic.result').length >= 3
      );
      const results = frames.filter((frame) => frame.type === 'logic.result') as Array<Record<string, any>>;
      expect(results.find((frame) => frame.id === 'ws-1')?.verdict?.status).toBe('proved');
      expect(results.find((frame) => frame.id === 'ws-2')?.ok).toBe(true);
      expect(results.find((frame) => frame.id === 'ws-3')?.output).toBe('parent(john, X)');
      ws.close();
    } finally {
      await server.close();
    }
  });
});
