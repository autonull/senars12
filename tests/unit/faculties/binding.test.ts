import { describe, expect, it } from 'vitest';
import { FacultyEngine } from '@senars/faculties/engine';
import { degradeChain, resolveBinding, type FacultyManifest } from '@senars/faculties/manifest';
import { FacultyRegistry, type FacultySpec } from '@senars/faculties/specs';
import { termFactory } from '@senars/terms/kernel-terms';
import { OracleRegistry, type Oracle } from '@senars/oracles/oracle';

/**
 * Faculty binding fold (TODO15 §1.5/S3.1): manifests score by (standing,
 * trust ceiling, quoted cost) with id tie-break; decisions are recorded;
 * degradation walks `degradeTo` hops and exhaustion rethrows the original
 * oracle error; unbound capabilities refuse loudly before any oracle work.
 */
const manifest = (overrides: Partial<FacultyManifest> & { id: string }): FacultyManifest => ({
  provides: 'inference',
  costModel: 1,
  trustCeiling: 1,
  isolation: 'in-process',
  egress: ['engine.z3'],
  ...overrides,
});

describe('resolveBinding', () => {
  it('ranks by standing, then trust ceiling, then cost, then id', () => {
    const manifests = [
      manifest({ id: 'cheap', costModel: 0.1 }),
      manifest({ id: 'trusted', trustCeiling: 0.9, costModel: 5 }),
      manifest({ id: 'standing', standing: { f: 1, c: 0.8 }, costModel: 9 }),
      manifest({ id: 'also-standing', standing: { f: 1, c: 0.8 }, costModel: 9 }),
      manifest({ id: 'other', provides: 'abduction' }),
    ];
    const decision = resolveBinding('inference', manifests);
    expect(decision.manifestId).toBe('also-standing'); // tie on standing+cost → id order
    expect(decision.scores.map((s) => s.manifestId)).toEqual([
      'also-standing',
      'standing',
      'cheap',
      'trusted',
    ]);
  });

  it('refuses unbound capabilities loudly', () => {
    expect(() => resolveBinding('inference', [])).toThrow(/No faculty manifest provides/);
    expect(() =>
      resolveBinding('inference', [manifest({ id: 'x', provides: 'abduction' })])
    ).toThrow(/No faculty manifest provides/);
  });

  it('degradeChain follows degradeTo and stops at cycles', () => {
    const manifests = [
      manifest({ id: 'a', degradeTo: 'b' }),
      manifest({ id: 'b', degradeTo: 'a' }),
    ];
    const decision = resolveBinding('inference', manifests);
    expect(degradeChain(decision, manifests).map((m) => m.id)).toEqual(['a', 'b']);
  });
});

const spec = (name: FacultySpec['name'], fallback: FacultySpec['fallback']): FacultySpec => ({
  name,
  description: 'test',
  category: 'reasoning',
  inputSchema: null,
  outputSchema: null,
  oracleOperation: 'engine.z3',
  fallback,
  enabled: true,
  priority: 1,
  budgetCost: 1,
  maxConcurrency: 1,
  timeoutMs: 1000,
});

const failingOracle = (): Oracle => ({
  operation: 'engine.z3',
  provider: 'test',
  call: async () => {
    throw new Error('oracle down');
  },
  isAvailable: async () => true,
  getStats: () => ({
    totalCalls: 0,
    successfulCalls: 0,
    failedCalls: 0,
    pinnedCalls: 0,
    totalDurationMs: 0,
  }),
});

describe('FacultyEngine binding + degradation', () => {
  const term = termFactory.variable('a');

  it('engine faculties refuse without a caller-supplied program (no fabricated script)', async () => {
    const registry = new FacultyRegistry();
    registry.register(spec('inference', async () => null));
    const oracles = new OracleRegistry();
    oracles.register(failingOracle());
    const engine = new FacultyEngine({ registry, oracles, telemetry: false });
    await expect(engine.invoke({ faculty: 'inference', primary: term })).rejects.toThrow(
      /requires context\.metadata\.z3Script/
    );
  });

  it('degrades along degradeTo when the chosen faculty fallback yields nothing', async () => {
    const registry = new FacultyRegistry();
    registry.register(spec('inference', async () => null));
    registry.register(
      spec('abduction', async (input) => ({
        faculty: 'abduction',
        result: 'degraded',
        confidence: 0.5,
        durationMs: 0,
        ...(input ? {} : {}),
      }))
    );
    const oracles = new OracleRegistry();
    oracles.register(failingOracle());
    const engine = new FacultyEngine({
      registry,
      oracles,
      telemetry: false,
      manifests: [
        manifest({ id: 'm-inference', degradeTo: 'core:abduction' }),
        manifest({ id: 'core:abduction', provides: 'abduction' }),
      ],
    });

    const output = await engine.invoke({
      faculty: 'inference',
      primary: term,
      context: { metadata: { z3Script: '(check-sat)' } },
    });
    expect(output.result).toBe('degraded');
    expect(output.fallbackUsed).toBe(true);
    expect(output.oracleMeta?.manifestId).toBe('core:abduction');
    expect(output.oracleMeta?.degradedFrom).toBe('m-inference');
    expect(output.oracleMeta?.effect).toEqual({
      kind: 'oracle:engine.z3',
      evidenceKind: 'solver',
      egress: 'none',
      budgetDims: ['derivation'],
    });
  });

  it('default manifests keep the pre-S3.1 fallback path (no degrade hop)', async () => {
    const registry = new FacultyRegistry();
    registry.register(
      spec('inference', async () => ({
        faculty: 'inference',
        result: 'symbolic',
        confidence: 0.4,
        durationMs: 0,
      }))
    );
    const oracles = new OracleRegistry();
    oracles.register(failingOracle());
    const engine = new FacultyEngine({ registry, oracles, telemetry: false });

    const output = await engine.invoke({
      faculty: 'inference',
      primary: term,
      context: { metadata: { z3Script: '(check-sat)' } },
    });
    expect(output.result).toBe('symbolic');
    expect(output.oracleMeta?.manifestId).toBe('core:inference');
    expect(output.oracleMeta?.degradedFrom).toBeUndefined();
  });

  it('refuses invocation when no manifest provides the capability', async () => {
    const registry = new FacultyRegistry();
    registry.register(spec('inference', async () => null));
    const oracles = new OracleRegistry();
    oracles.register(failingOracle());
    const engine = new FacultyEngine({ registry, oracles, telemetry: false, manifests: [] });
    await expect(
      engine.invoke({
        faculty: 'inference',
        primary: term,
        context: { metadata: { z3Script: '(check-sat)' } },
      })
    ).rejects.toThrow(/No faculty manifest provides/);
  });
});
