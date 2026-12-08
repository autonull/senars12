import { describe, expect, it } from 'vitest';
import { createRuntimeInstance } from '../../../src/facade/runtime-instance';
import { LensRegistry } from '../../../src/facade/lens-registry';
import { getProfile, instantiateProfile } from '../../../src/profiles/index';
import { mintCognitiveEvent, type CognitiveEvent } from '../../../src/schemas/cognitive-events';

/**
 * Lens registry + auditor profile (TODO15 §1.5/S3.2, C48): per-instance named
 * log filters replace the deleted Deck catalogs; the auditor builtin profile
 * names lenses that every instance carries.
 */
describe('LensRegistry', () => {
  it('instances start with builtin lenses and stay isolated', () => {
    const a = createRuntimeInstance();
    const b = createRuntimeInstance();
    expect(a.lenses.list().map((l) => l.id)).toEqual(['all', 'derivations', 'proposals']);
    a.lenses.register({ id: 'custom', types: ['proposal.admitted'] });
    expect(b.lenses.has('custom')).toBe(false);
    expect(a.lenses).toBeInstanceOf(LensRegistry);
  });

  it('admits by type allowlist and predicate; require refuses unknown lenses', () => {
    const registry = createRuntimeInstance().lenses;
    const admitted: CognitiveEvent = mintCognitiveEvent('proposal.admitted', {
      engine: 'proposer',
      correlationId: 'c1',
      payload: { proposalId: 'p', kind: 'content', schemaVersion: 1, baseRevision: 0, resultingRevision: 1 },
    });
    expect(registry.admits(registry.require('proposals'), admitted)).toBe(true);
    expect(registry.admits(registry.require('derivations'), admitted)).toBe(false);
    expect(registry.admits(registry.require('all'), admitted)).toBe(true);
    expect(() => registry.require('nope')).toThrow(/Unknown lens/);
  });
});

describe('auditor profile', () => {
  it('is a builtin zero-LM profile naming instance lenses', () => {
    const auditor = getProfile('auditor');
    expect(auditor?.requiresLM).toBe(false);
    expect(auditor?.faculties).toEqual(['evaluation', 'governance', 'revision']);
    const instance = instantiateProfile(auditor!);
    expect(instance.faculties.get('evaluation')).toBeDefined();
    expect(instance.faculties.get('inference')).toBeUndefined();
    for (const lensId of auditor!.lenses ?? []) {
      expect(instance.lenses.has(lensId)).toBe(true);
    }
  });
});
