/**
 * Inference-faculty real wiring (TODO16 A3) — the `inference` faculty
 * (engine.tau-prolog) derives its program/query from the primary and
 * secondary kernel terms, tau-prolog solutions parse into conclusions
 * by applying bindings to the query term, and an invocation with no
 * program source still refuses (fallback-empty, never fabricated).
 * The choice recorded here: tau-prolog path (in-tree SLD resolver
 * stays the logics module's own engine; faculties bind the oracle seam).
 */

import { describe, expect, it } from 'vitest';
import { FacultyEngine } from '@senars/faculties/engine';
import { termInterner } from '@senars/terms/kernel-terms/intern';

const fact = termInterner.inheritance(termInterner.constant('a'), termInterner.constant('b'));
const query = termInterner.inheritance(termInterner.variable('x'), termInterner.constant('b'));
const underivable = termInterner.inheritance(
  termInterner.variable('x'),
  termInterner.constant('c')
);

interface InferenceResult {
  conclusions: Array<{ term: unknown; bindings: Record<string, unknown>; inferenceType: string }>;
}

const engine = () => new FacultyEngine({ telemetry: false });

describe('inference faculty — derived program/query', () => {
  it('derives a real conclusion from a derivable premise pair', async () => {
    const output = await engine().invoke<InferenceResult>({
      faculty: 'inference',
      primary: query,
      secondary: fact,
    });
    expect(output.fallbackUsed).toBe(false);
    expect(output.result.conclusions).toHaveLength(1);
    // Binding applied to the query term yields the fact itself.
    expect(output.result.conclusions[0]!.term).toEqual(fact);
    expect(output.result.conclusions[0]!.bindings).toEqual({ X: 'a' });
  });

  it('yields no conclusions for an underivable query', async () => {
    const output = await engine().invoke<InferenceResult>({
      faculty: 'inference',
      primary: underivable,
      secondary: fact,
    });
    expect(output.fallbackUsed).toBe(false);
    expect(output.result.conclusions).toEqual([]);
  });

  it('refuses loud (fallback-empty) with no program source', async () => {
    const output = await engine().invoke<InferenceResult>({
      faculty: 'inference',
      primary: query,
    });
    expect(output.fallbackUsed).toBe(true);
    expect(output.result.conclusions).toEqual([]);
  });

  it('still honors caller-supplied prologProgram/prologQuery metadata', async () => {
    const output = await engine().invoke<InferenceResult>({
      faculty: 'inference',
      primary: termInterner.constant('q'),
      context: { metadata: { prologProgram: 'p2(a).', prologQuery: 'p2(A).' } },
    });
    expect(output.fallbackUsed).toBe(false);
    expect(output.result.conclusions).toHaveLength(1);
    expect(output.result.conclusions[0]!.bindings).toEqual({ A: 'a' });
  });
});
