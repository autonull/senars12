import { describe, expect, it } from 'vitest';
import {
  compositeMeasurement,
  InMemoryMeasurement,
} from '../../../src/kernel/measurement';
import { createGateRegistry } from '../../../src/governance/gates/GateRegistry';
import { createRuntimeInstance } from '../../../src/facade/runtime-instance';

/**
 * Measurement port (TODO15 §1.1/S3.2, C57): one kernel port with in-memory,
 * composite, and telemetry facets; gates record through the instance port.
 */
describe('InMemoryMeasurement', () => {
  it('counts gate decisions, vetoes, handovers, promotions, and generic records', () => {
    const memory = new InMemoryMeasurement();
    memory.recordGateDecision('budget', 'derivation', true);
    memory.recordGateDecision('budget', 'derivation', false, 'cycle-budget');
    memory.recordSchemaPromotion('scope-a', 2);
    memory.recordHandover();
    memory.recordBagPressure('bag-1', 0.5);
    memory.record('custom.counter', 3, { label: 'x' });

    expect(memory.gateDecisions).toHaveLength(2);
    expect(memory.counters.get('gate.decisions.budget{decision=granted}')).toBe(1);
    expect(memory.counters.get('gate.decisions.budget{decision=denied}')).toBe(1);
    expect(memory.counters.get('gate.vetoes.budget{reason=cycle-budget}')).toBe(1);
    expect(memory.counters.get('schema.promotions{scope=scope-a}')).toBe(2);
    expect(memory.counters.get('handovers')).toBe(1);
    expect(memory.counters.get('custom.counter{label=x}')).toBe(3);
  });

  it('runs registered probes', async () => {
    const memory = new InMemoryMeasurement();
    memory.addProbe(async () => ({ name: 'ok-probe', healthy: true }));
    memory.addProbe(async () => ({ name: 'bad-probe', healthy: false, detail: 'down' }));
    await expect(memory.probe()).resolves.toEqual([
      { name: 'ok-probe', healthy: true },
      { name: 'bad-probe', healthy: false, detail: 'down' },
    ]);
  });
});

describe('compositeMeasurement', () => {
  it('fans out records and concatenates probes', async () => {
    const a = new InMemoryMeasurement();
    const b = new InMemoryMeasurement();
    a.addProbe(async () => ({ name: 'a', healthy: true }));
    b.addProbe(async () => ({ name: 'b', healthy: true }));
    const composite = compositeMeasurement(a, b);
    composite.recordGateDecision('action', 'authorize', true);
    expect(a.gateDecisions).toHaveLength(1);
    expect(b.gateDecisions).toHaveLength(1);
    await expect(composite.probe()).resolves.toHaveLength(2);
  });
});

describe('gate + instance wiring', () => {
  it('gates record decisions into the bound measurement port', () => {
    const memory = new InMemoryMeasurement();
    const registry = createGateRegistry(memory);
    const output = registry.getBudgetGate().check({ operation: 'derivation', estimatedCost: 1 });
    expect(output.granted).toBe(true);
    expect(memory.gateDecisions).toContainEqual(
      expect.objectContaining({ gate: 'budget', granted: true })
    );
  });

  it('RuntimeInstance gates record into the instance measurement', () => {
    const memory = new InMemoryMeasurement();
    const instance = createRuntimeInstance({ measurement: memory });
    expect(instance.measurement).toBe(memory);
    instance.gates.getBudgetGate().check({ operation: 'derivation', estimatedCost: 1 });
    expect(memory.gateDecisions.length).toBeGreaterThan(0);
  });

  it('default instance measurement still records (telemetry adapter)', () => {
    const instance = createRuntimeInstance();
    expect(instance.measurement).toBeDefined();
    expect(() =>
      instance.gates.getBudgetGate().check({ operation: 'derivation', estimatedCost: 1 })
    ).not.toThrow();
  });
});
