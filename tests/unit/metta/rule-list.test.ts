import { createMeTTa, formatMeTTaAtom, parseMeTTa } from '@senars/metta';
import { describe, expect, it } from 'vitest';

describe('MeTTa runtime rules', () => {
  it('lists and clears defined rules', () => {
    const runtime = createMeTTa();
    runtime.define(parseMeTTa('(add $x 0)'), parseMeTTa('$x'));
    runtime.define(parseMeTTa('(add $x (succ $y))'), parseMeTTa('(succ (add $x $y))'));

    expect(runtime.ruleCount()).toBe(2);
    expect(
      runtime
        .listRules()
        .map(({ pattern, body }) => `(= ${formatMeTTaAtom(pattern)} ${formatMeTTaAtom(body)})`)
    ).toEqual(['(= (add $x 0) $x)', '(= (add $x (succ $y)) (succ (add $x $y)))']);

    runtime.clearRules();
    expect(runtime.ruleCount()).toBe(0);
    expect(runtime.listRules()).toEqual([]);
  });
});
