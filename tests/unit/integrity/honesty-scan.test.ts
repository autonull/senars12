/**
 * Honesty census probe (TODO16 A2) — the gate must bite: a planted stub
 * in shipped-source shape goes red, honest surfaces stay green, and the
 * real tree is clean. The planted samples mirror the shapes sessions
 * 9–10 removed by hand (`createStub*` factories, placeholder returns,
 * simulated success).
 */

import { describe, expect, it } from 'vitest';
import { scanHonesty, scanText } from '../../../scripts/lib/honesty.ts';
import { ROOT } from '../../../scripts/lib/core/root.ts';

const FILE = 'packages/example/src/stubby.ts';

describe('honesty census — planted stubs bite', () => {
  it('flags a createStub factory', () => {
    const violations = scanText(FILE, 'export const createStubOracle = () => ({ confidence: 0.8 });');
    expect(violations.map((v) => v.marker)).toContain('createStub');
  });

  it('flags a placeholder return', () => {
    const violations = scanText(FILE, 'return true; // Placeholder');
    expect(violations.map((v) => v.marker)).toContain('placeholder-comment');
  });

  it('flags a simulated response and a not-implemented body', () => {
    expect(scanText(FILE, "return { feedback: 'simulated response' };").length).toBeGreaterThan(0);
    expect(scanText(FILE, "throw new Error('not yet implemented');").length).toBeGreaterThan(0);
  });

  it('flags a new Stub class outside the allowlist', () => {
    const violations = scanText(FILE, 'export class FakeStubProvider {}');
    expect(violations.map((v) => v.marker)).toContain('stub-class');
  });

  it('flags retired-spec imports (TODO17 Batch A deletions)', () => {
    // Specifiers assembled at runtime: exports:audit's scanner keys on
    // `from '<quote>@senars/` adjacency in file text — this test plants
    // strings for scanText, it does not import them.
    const specOf = (...parts: string[]): string => parts.join('/');
    for (const sample of [
      'import { recordClaim } from ' + JSON.stringify(specOf('@senars/observe', 'reputation')) + ';',
      'import { main } from ' + JSON.stringify(specOf('@senars/bin', 'completion')) + ';',
    ]) {
      const violations = scanText(FILE, sample);
      expect(violations.map((v) => v.marker), sample).toContain('retired-spec');
    }
    // The surviving home stays clean: commands/completion is not retired.
    expect(scanText(FILE, "import { completionModule } from '@senars/bin/commands/completion';")).toEqual([]);
  });

  it('passes honest code', () => {
    const honest = [
      'export function answer(q: string): string | null {',
      '  return q.length > 0 ? derive(q) : null; // undecodable input: no answer',
      '}',
    ].join('\n');
    expect(scanText(FILE, honest)).toEqual([]);
  });
});

describe('honesty census — the shipped tree is clean', () => {
  it('reports no violations under packages/*/src + ui/src', () => {
    expect(scanHonesty(ROOT)).toEqual([]);
  });
});
