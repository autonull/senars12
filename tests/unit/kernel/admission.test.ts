import { describe, expect, it } from 'vitest';
import {
  canLowerProtection,
  checkEffects,
  findClass,
  isBarred,
  type MutationClassDescriptor,
} from '../../../src/kernel/admission';

/**
 * Mutation-class engine (TODO15 §1.2/1.3 S2c): the firewall is one table
 * row, protected status is structural, ports are the write ceiling.
 */
const reward: MutationClassDescriptor = {
  id: 'reward',
  allowedPorts: ['policy-weights', 'attention'],
  barredFrom: [],
  protected: false,
  reversible: true,
  clock: 'sec',
  tierBySource: {},
  minTrust: 0,
  collapseRule: 'min',
  requiredEvidenceKinds: [],
  evidenceKinds: [],
  budgetDims: [],
  queuePolicy: 'refuse-newest',
  maxEffectAttempts: 3,
  pendingTtlMs: 60_000,
};

const belief: MutationClassDescriptor = {
  ...reward,
  id: 'belief',
  allowedPorts: ['belief-truth'],
  barredFrom: ['reward'],
  protected: true,
  standingMode: 'identity',
};

const table = [reward, belief];

describe('mutation class engine', () => {
  it('the firewall is one row: reward barred from belief ports', () => {
    expect(isBarred(table, 'reward', 'belief')).toBe(true);
    expect(isBarred(table, 'belief', 'reward')).toBe(false);
    const refused = checkEffects(belief, { writes: ['belief-truth'], egress: [] }, 'reward');
    expect(refused.ok).toBe(false);
  });

  it('writes outside allowedPorts are refused', () => {
    const result = checkEffects(reward, { writes: ['belief-truth'], egress: [] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.detail).toContain('belief-truth');
  });

  it('declared writes inside the row pass', () => {
    expect(checkEffects(reward, { writes: ['policy-weights'], egress: [] }).ok).toBe(true);
    expect(checkEffects(belief, { writes: ['belief-truth'], egress: [] }).ok).toBe(true);
  });

  it('protected rows cannot be lowered below kernel tier', () => {
    expect(canLowerProtection(belief, 'governed')).toBe(false);
    expect(canLowerProtection(belief, 'kernel')).toBe(true);
    expect(canLowerProtection(reward, 'governed')).toBe(true);
  });

  it('findClass looks rows up by id', () => {
    expect(findClass(table, 'belief')).toBe(belief);
    expect(findClass(table, 'nope')).toBeUndefined();
  });
});
