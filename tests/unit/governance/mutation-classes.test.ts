import { describe, expect, it } from 'vitest';
import { MUTATION_CLASS_TABLE } from '../../../src/governance/mutation-classes';
import { findClass, isBarred } from '../../../src/kernel/admission';

/**
 * Loaded mutation-class table (TODO15 §1.3): the firewall rows, protected
 * classes, and clock/tier assignments are data — asserted here so table
 * edits are deliberate.
 */
describe('MUTATION_CLASS_TABLE', () => {
  it('contains the core classes', () => {
    const ids = MUTATION_CLASS_TABLE.map((d) => d.id).sort();
    expect(ids).toEqual([
      'attention',
      'belief',
      'faculty',
      'goal',
      'head',
      'kernel',
      'knob',
      'patch',
      'policy',
      'profile',
      'projection',
      'reward',
      'rule',
    ]);
  });

  it('epistemic firewall: reward barred from belief and goal', () => {
    expect(isBarred(MUTATION_CLASS_TABLE, 'reward', 'belief')).toBe(true);
    expect(isBarred(MUTATION_CLASS_TABLE, 'reward', 'goal')).toBe(true);
    expect(isBarred(MUTATION_CLASS_TABLE, 'belief', 'reward')).toBe(false);
  });

  it('belief, goal, and policy are protected; clocks escalate by class', () => {
    expect(findClass(MUTATION_CLASS_TABLE, 'belief')?.protected).toBe(true);
    expect(findClass(MUTATION_CLASS_TABLE, 'goal')?.protected).toBe(true);
    expect(findClass(MUTATION_CLASS_TABLE, 'policy')?.protected).toBe(true);
    expect(findClass(MUTATION_CLASS_TABLE, 'policy')?.clock).toBe('weeks');
    expect(findClass(MUTATION_CLASS_TABLE, 'attention')?.clock).toBe('ms');
    expect(findClass(MUTATION_CLASS_TABLE, 'head')?.requiredEvidenceKinds).toContain('shadow');
  });
});
