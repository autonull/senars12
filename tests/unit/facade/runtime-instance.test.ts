import { describe, expect, it } from 'vitest';
import { createRuntimeInstance } from '../../../src/facade/runtime-instance';

/**
 * RuntimeInstance isolation (TODO15 §1.5/D10): two instances share no
 * registries, scopes, gates, or env parts — the property shadow validation
 * and profile cells in one process depend on.
 */
describe('createRuntimeInstance', () => {
  it('assembles all parts from factories', () => {
    const instance = createRuntimeInstance();
    expect(instance.faculties.getAll().length).toBeGreaterThan(0);
    expect(instance.oracles.getAll().map((o) => o.operation)).toContain('embedding.generate');
    expect(instance.gates.isInitialized()).toBe(false);
    expect(instance.gates.getPerceptionGate()).toBeDefined();
    expect(instance.codecs.getTypeNames()).toContain('Task');
    expect(instance.env.oracles).toBe(instance.oracles);
    expect(instance.env.faculties).toBe(instance.faculties);
  });

  it('instances are fully isolated', () => {
    const a = createRuntimeInstance();
    const b = createRuntimeInstance();
    expect(a.faculties).not.toBe(b.faculties);
    expect(a.oracles).not.toBe(b.oracles);
    expect(a.gates).not.toBe(b.gates);
    expect(a.contracts).not.toBe(b.contracts);
    expect(a.threadScope).not.toBe(b.threadScope);
    expect(a.codecs).not.toBe(b.codecs);
    expect(a.env.clock).not.toBe(b.env.clock);

    a.threadScope.get('corr-1').sourceKey = 'a-only';
    expect(b.threadScope.has('corr-1')).toBe(false);

    a.faculties.register({ name: 'probe-faculty', enabled: true } as never);
    expect(a.faculties.get('probe-faculty')).toBeDefined();
    expect(b.faculties.get('probe-faculty')).toBeUndefined();
  });

  it('accepts injected parts', () => {
    const threadScope = createRuntimeInstance().threadScope;
    const instance = createRuntimeInstance({ threadScope, seed: 42 });
    expect(instance.threadScope).toBe(threadScope);
  });
});
