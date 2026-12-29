import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearActivity, latestOutcomes } from '../../src/client/core/outcome';
import { dispatch, intentAvailability } from '../../src/client/core/intent-registry';
import { setCapability } from '../../src/client/core/capabilities';
import { command, resolveIntentAvailability } from '../../src/client/framework/intent';

beforeEach(() => {
  clearActivity();
  setCapability('reasoning', false);
});

afterEach(() => {
  setCapability('reasoning', false);
  clearActivity();
});

describe('intent metadata and availability', () => {
  it('declares undo policy and carries availability reasons', () => {
    const uiCommand = command('test.ui', 'UI action', 'Test', () => {}, { undo: 'ui' });
    expect(uiCommand.undo).toBe('ui');
    expect(resolveIntentAvailability(uiCommand)).toEqual({ available: true });

    const gated = command('test.gated', 'Gated', 'Test', () => {}, {
      available: () => false,
      disabledReason: 'Needs a connected engine',
    });
    expect(resolveIntentAvailability(gated)).toEqual({
      available: false,
      reason: 'Needs a connected engine',
    });

    const explicit = command('test.explicit', 'Explicit', 'Test', () => {}, {
      availability: () => ({ available: false, reason: 'Explicit reason' }),
    });
    expect(resolveIntentAvailability(explicit)).toEqual({
      available: false,
      reason: 'Explicit reason',
    });
  });

  it('exposes disabled reasons through the catalog and refuses unavailable dispatch with an outcome', () => {
    const availability = intentAvailability('reasoning.submit');
    expect(availability.available).toBe(false);
    expect(availability.reason).toContain('Enable Reasoning');

    expect(dispatch('reasoning.submit', { term: '<a --> b>.', mode: 'belief' })).toBe(false);
    expect(latestOutcomes()[0]).toMatchObject({
      intent: 'reasoning.submit',
      status: 'refused',
      message: availability.reason,
    });

    setCapability('reasoning', true);
    expect(intentAvailability('reasoning.submit').available).toBe(true);
  });
});
