import { createDefaultReasoningBudget, KernelBudgetGate } from '@senars/governance/gates/KernelBudgetGate';
import { NOOP_MEASUREMENT } from '@senars/kernel/measurement';
import { describe, expect, it } from 'vitest';

/**
 * A gate verdict is metered once per budget charge, and a charge is one candidate
 * rule per premise pair — so `ControlBudgets.charge` runs in the thousands per cycle.
 *
 * `decideAndRecord` used to mint a correlation id for every one of them, up front,
 * before it knew whether the verdict was a refusal. The id reached a span and an
 * event, neither of which exists on a grant, so the whole cost was discarded work.
 * The id is now minted by a memoized thunk the decision asks for, which is the
 * same answer whenever the decision actually needs one.
 *
 * Counted through the gate's correlation-id source seam and a no-op measurement port,
 * so concurrent test files sharing the process module cache cannot replace the id
 * source or globally enable tracing.
 */
const withCountedIds = (
  fn: (minted: () => number, correlationIdSource: () => string) => void
): void => {
  let calls = 0;
  const correlationIdSource = (): string => {
    calls++;
    return `minted-${calls}`;
  };
  fn(() => calls, correlationIdSource);
};

describe('gate correlation ids are minted where they are used', () => {
  it('mints nothing for a grant, however many it grants', () => {
    withCountedIds((minted, correlationIdSource) => {
      const gate = new KernelBudgetGate({
        defaultBudget: { ...createDefaultReasoningBudget(), maxLMCalls: 1000 },
        correlationIdSource,
        measurement: NOOP_MEASUREMENT,
      });
      const before = minted();
      for (let i = 0; i < 500; i++) {
        expect(gate.check({ operation: 'lm-call', estimatedCost: 1 }).granted).toBe(true);
      }
      expect(minted()).toBe(before);
      expect(gate.getEventLog()).toHaveLength(0);
    });
  });

  it('mints exactly one for a refusal, and the event carries it', () => {
    withCountedIds((minted, correlationIdSource) => {
      const gate = new KernelBudgetGate({
        defaultBudget: { ...createDefaultReasoningBudget(), maxLMCalls: 1 },
        correlationIdSource,
        measurement: NOOP_MEASUREMENT,
      });
      gate.check({ operation: 'lm-call', estimatedCost: 1 });
      const before = minted();

      const refused = gate.check({ operation: 'lm-call', estimatedCost: 1 });

      expect(refused.granted).toBe(false);
      expect(minted() - before).toBe(1);
      const exhausted = gate.getEventLog().filter((e) => e.type === 'budget.exhausted');
      expect(exhausted).toHaveLength(1);
      expect(exhausted[0]?.correlationId).toBe(`minted-${before + 1}`);
    });
  });

  it("uses a caller's correlation id rather than minting one", () => {
    withCountedIds((minted, correlationIdSource) => {
      const gate = new KernelBudgetGate({
        correlationIdSource,
        measurement: NOOP_MEASUREMENT,
      });
      const before = minted();

      expect(
        gate.check({ operation: 'lm-call', estimatedCost: 1, correlationId: 'utterance-7' }).granted
      ).toBe(true);
      expect(
        gate.check({ operation: 'lm-call', estimatedCost: 1, correlationId: 'utterance-7' }).granted
      ).toBe(true);

      expect(minted()).toBe(before);
    });
  });
});
