import { describe, expect, it } from 'vitest';
import { ProposalLifecycle } from '../../src/proposal/lifecycle';
import type { BudgetGatePort } from '../../src/kernel/control-budgets';
import type { CognitiveEvent } from '../../src/schemas/cognitive-events';
import type { BudgetGateInput, BudgetGateOutput } from '../../src/schemas/gate-io';
import type { ReasoningBudget } from '../../src/schemas/index';
import { PROPOSAL_SCHEMA_VERSION } from '../../src/schemas/proposal';

/**
 * K8 pure-kernel bench (TODO15 §1.1/S1.4): an empty-profile ProposalLifecycle
 * — no faculty, no logic, no LM — admits one content proposal, charges the
 * budget through the kernel BudgetGatePort seam, and records exactly one
 * `proposal.admitted` event. Nothing is derived: the only event in the sink
 * is the admission itself.
 *
 * The judge→quote→commit sequence below is the composition-root wiring the
 * bench exists to pin; S2c(b) moves the quote inside the judge.
 */
describe('pure-kernel bench (K8)', () => {
  it('admits one content proposal with no faculty invoked', () => {
    const events: CognitiveEvent[] = [];
    const checks: BudgetGateInput[] = [];
    const budget: ReasoningBudget = {
      maxCycles: 100,
      maxDepth: 10,
      maxMemoryOps: 1000,
      maxLMCalls: 0,
      consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
    };
    const port: BudgetGatePort = {
      check(input: BudgetGateInput): BudgetGateOutput {
        checks.push(input);
        return { granted: (input.estimatedCost ?? 1) <= budget.maxCycles };
      },
      getBudget: () => budget,
      createScope: () => {},
      resetConsumption: () => {},
      getScopeBudget: () => undefined,
    };

    const lifecycle = new ProposalLifecycle(undefined, (event) => events.push(event));
    const proposal = {
      proposalId: 'k8-probe',
      schemaVersion: PROPOSAL_SCHEMA_VERSION,
      baseRevision: 0,
      cyclesPerProposal: 1,
      issuedAtCycle: 0,
      kind: 'content' as const,
      references: [],
      payload: { taskType: 'belief' as const, term: '(cat --> animal)' },
    };
    expect(lifecycle.submit(proposal)).toBe(true);

    const [verdict] = lifecycle.admit();
    expect(verdict?.admitted).toBe(true);
    if (!verdict?.admitted) return;

    const quote = port.check({
      operation: 'proposal-application',
      estimatedCost: verdict.proposal.cyclesPerProposal,
    });
    expect(quote.granted).toBe(true);
    expect(checks).toHaveLength(1);

    expect(lifecycle.commit(verdict)).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe('proposal.admitted');
    expect(lifecycle.stats()).toMatchObject({ admitted: 1, revision: 1, contentPending: 0 });
  });
});
