import { describe, expect, it } from 'vitest';
import { FacultyEngine } from '@senars/faculties/engine';
import type { FacultyManifest } from '@senars/faculties/manifest';
import { FacultyRegistry, type FacultySpec } from '@senars/faculties/specs';
import { termFactory } from '@senars/terms/kernel-terms';
import { OracleRegistry, type Oracle } from '@senars/oracles/oracle';

/**
 * Degradation bench (TODO15 §1.10/S3.4): faculty failure degrades only along
 * recorded `degradeTo` hops — no silent swaps. Exhaustion rethrows the
 * original oracle error; unbound capabilities refuse before any oracle work.
 */
const failSpec = (name: FacultySpec['name'], calls: { n: number }): FacultySpec => ({
  name,
  description: 'bench',
  category: 'reasoning',
  inputSchema: null,
  outputSchema: null,
  oracleOperation: 'engine.z3',
  fallback: async () => {
    calls.n++;
    return null;
  },
  enabled: true,
  priority: 1,
  budgetCost: 1,
  maxConcurrency: 1,
  timeoutMs: 1000,
});

const countingOracle = (calls: { n: number }): Oracle => ({
  operation: 'engine.z3',
  provider: 'bench',
  call: async () => {
    calls.n++;
    throw new Error('oracle down');
  },
  isAvailable: async () => true,
  getStats: () => ({
    totalCalls: calls.n,
    successfulCalls: 0,
    failedCalls: calls.n,
    pinnedCalls: 0,
    totalDurationMs: 0,
  }),
});

const manifest = (overrides: Partial<FacultyManifest> & { id: string }): FacultyManifest => ({
  provides: 'inference',
  costModel: 1,
  trustCeiling: 1,
  isolation: 'in-process',
  egress: ['engine.z3'],
  ...overrides,
});

const term = termFactory.variable('a');

describe('degradation bench', () => {
  it('degrades only along the recorded hop; primary oracle called once', async () => {
    const fallbackCalls = { n: 0 };
    const registry = new FacultyRegistry();
    registry.register(failSpec('inference', fallbackCalls));
    registry.register({
      ...failSpec('abduction', fallbackCalls),
      fallback: async () => {
        fallbackCalls.n++;
        return {
          faculty: 'abduction' as never,
          result: 'degraded',
          confidence: 0.5,
          durationMs: 0,
        };
      },
    });
    const oracles = new OracleRegistry();
    const oracleCalls = { n: 0 };
    oracles.register(countingOracle(oracleCalls));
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
    expect(output.oracleMeta?.degradedFrom).toBe('m-inference');
    expect(oracleCalls.n).toBe(1); // degrade hop is local — no second oracle attempt
    expect(fallbackCalls.n).toBe(2); // primary fallback tried, then degrade target
  });

  it('exhausted chains rethrow the original oracle error (no silent swap)', async () => {
    const fallbackCalls = { n: 0 };
    const registry = new FacultyRegistry();
    registry.register(failSpec('inference', fallbackCalls));
    const oracles = new OracleRegistry();
    oracles.register(countingOracle({ n: 0 }));
    const engine = new FacultyEngine({ registry, oracles, telemetry: false });

    await expect(
      engine.invoke({
        faculty: 'inference',
        primary: term,
        context: { metadata: { z3Script: '(check-sat)' } },
      })
    ).rejects.toThrow('oracle down');
    expect(fallbackCalls.n).toBe(1);
  });

  it('unbound capabilities refuse before any oracle work', async () => {
    const registry = new FacultyRegistry();
    registry.register(failSpec('inference', { n: 0 }));
    const oracles = new OracleRegistry();
    const oracleCalls = { n: 0 };
    oracles.register(countingOracle(oracleCalls));
    const engine = new FacultyEngine({ registry, oracles, telemetry: false, manifests: [] });

    await expect(
      engine.invoke({
        faculty: 'inference',
        primary: term,
        context: { metadata: { z3Script: '(check-sat)' } },
      })
    ).rejects.toThrow(/No faculty manifest provides/);
    expect(oracleCalls.n).toBe(0);
  });

  it('fallback disabled never invokes fallbacks', async () => {
    const fallbackCalls = { n: 0 };
    const registry = new FacultyRegistry();
    registry.register(failSpec('inference', fallbackCalls));
    const oracles = new OracleRegistry();
    oracles.register(countingOracle({ n: 0 }));
    const engine = new FacultyEngine({
      registry,
      oracles,
      telemetry: false,
      enableFallback: false,
    });

    await expect(
      engine.invoke({
        faculty: 'inference',
        primary: term,
        context: { metadata: { z3Script: '(check-sat)' } },
      })
    ).rejects.toThrow('oracle down');
    expect(fallbackCalls.n).toBe(0);
  });
});
