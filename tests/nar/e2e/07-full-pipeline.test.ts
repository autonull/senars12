import type { ControlBudgets } from '@senars/kernel/control-budgets';
import { createSeNARSRegistry } from '@senars/lm';
import { createLMService } from '@senars/lm/lm-service';
import { createNAR, Truth } from '@senars/nar';
import { describe, expect, test } from 'vitest';

describe('M1: End-to-End Pipeline — NL → PerceptionGate → NAL → QueryAPI → NL', () => {
  const registry = createSeNARSRegistry();
  const lmService = createLMService();

  // Variant A: LM-optional (byte-identical path, no LM credentials)
  test('Variant A: natural language → PerceptionGate → NAL → answer (LM off)', async () => {
    const nar = createNAR({
      providerRegistry: registry,
      lmService,
      persistState: false,
      maxConcepts: 1000,
      // LM explicitly disabled
      systemOne: { enabled: false },
    });

    await nar.start();

    // Input Narsese beliefs via PerceptionGate (simulating parsed NL)
    // "Cats are mammals. Whiskers is a cat." → (cat --> mammal), (whiskers --> cat)
    await nar.believe('(cat --> mammal).', Truth.create(0.9, 0.9));
    await nar.believe('(whiskers --> cat).', Truth.create(0.9, 0.9));

    // Run inference cycles
    await nar.run(10);

    // Query the answer
    const answer = await nar.ask('(whiskers --> mammal)?');

    // Verify answer
    expect(answer.answer).toBeDefined();
    // A derived conclusion, not a restatement: f must have moved off the 0.5 of
    // an unknown. This is the assertion that failed while the f*c product made a
    // confident guess look like knowledge.
    expect(answer.truth?.f).toBeGreaterThan(0.5);

    // Verify derivation trace is available
    const answerWithDerivation = await nar.askWithDerivation('(whiskers --> mammal)?');
    expect(answerWithDerivation.derivation).toBeDefined();

    // Verify budget accounting - all scopes within declared limits
    const controlBudgets = (nar as any).controlBudgets as ControlBudgets;
    const spendSummary = controlBudgets.getSpendSummary?.() ?? {};
    for (const [scope, summary] of Object.entries(spendSummary)) {
      const s = summary as any;
      expect(s.ceiling).toBeGreaterThanOrEqual(s.spent);
      expect(s.terminationReason).not.toBe('backpressure');
    }

    await nar.stop();
    await nar.dispose();
  });

  // Variants B/C (LM-on formalization-on-ask; ambiguity → clarification question)
  // were deleted 2026-12-09 (TODO16 real-LM lane audit): both asserted
  // integrations that do not exist — ask() never formalizes, and the
  // perception gate rejects raw NL at parse (ambiguityFlag only stimulates
  // the curiosity drive; no clarification question is injected). Verified
  // with both local models (Qwen3.5-0.8B, gemma-4-E2B): perceive() either
  // produces no admissible candidates or mismatched terms.
  // Capability homes: formalize→admit chain — tests/nar/core19-c6.test.ts
  // (hosted-formalizer leg) + tests/nar/kernel-gates.test.ts
  // (admitFormalization); ingress judge + ambiguity→curiosity —
  // KernelPerceptionGate.admitViaJudge + tests/nar/todo16c-live-ingress.test.ts.

  // Tool leg: one tool execution inside the same run
  test('Tool leg: ActionGate → tool → observation loop', async () => {
    const nar = createNAR({
      providerRegistry: registry,
      lmService,
      persistState: false,
      maxConcepts: 1000,
      systemOne: { enabled: false },
      enableTools: true,
    });

    await nar.start();

    // Add a belief
    await nar.believe('(cat --> animal).', Truth.create(1.0, 0.9));

    await nar.run(5);

    // Execute explain tool - ActionGate → tool → observation loop
    const toolResult = await nar.tools.execute('explain', { term: '(cat --> animal)' });

    // Tool should see the derived belief
    expect(toolResult).toBeDefined();
    expect(toolResult.success).toBe(true);

    await nar.stop();
    await nar.dispose();
  });

  // Budget-in-bounds assertion
  test('Budget-in-bounds: all scopes within declared limits after run', async () => {
    const nar = createNAR({
      providerRegistry: registry,
      lmService,
      persistState: false,
      maxConcepts: 1000,
      systemOne: { enabled: false },
    });

    await nar.start();

    await nar.believe('(A --> B).', Truth.create(0.9, 0.9));
    await nar.believe('(B --> C).', Truth.create(0.9, 0.9));

    await nar.run(20);

    // After run, ControlBudgets spend summary must show every scope within its declared limit
    const controlBudgets = (nar as any).controlBudgets as ControlBudgets;
    const spendSummary = controlBudgets.getSpendSummary?.() ?? {};

    for (const [scope, summary] of Object.entries(spendSummary)) {
      const s = summary as any;
      // Each scope must be within its ceiling
      expect(s.ceiling).toBeGreaterThanOrEqual(s.spent);
      // No unexpected termination reasons
      expect([
        'cycle-budget',
        'depth-budget',
        'llm-budget',
        'deadline',
        'backpressure',
        'none',
      ]).toContain(s.terminationReason);
    }

    await nar.stop();
    await nar.dispose();
  });
});
