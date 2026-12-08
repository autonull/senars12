import { describe, expect, it } from 'vitest';
import {
  getProfile,
  instantiateProfile,
  listProfiles,
  mergeProfiles,
  profileToJSONSchema,
  validateProfile,
  type ProfileArtifact,
} from '../../../src/profiles/index';

/**
 * Profiles as artifacts (TODO15 §1.5/S3.2): builtin profile data preserved,
 * device constraints validated, instantiation filters faculties per profile
 * and wires LM oracles only for LM-requiring profiles. Empty profile legal.
 */
describe('builtin profiles', () => {
  it('carries the four builtin artifacts with their data', () => {
    expect(listProfiles().map((p) => p.id)).toEqual(['logic', 'coprocessor', 'agent', 'device', 'auditor']);
    expect(getProfile('device')?.faculties).toEqual(['inference', 'grounding']);
    expect(getProfile('device')?.requiresLM).toBe(false);
    expect(getProfile('agent')?.requiresLM).toBe(true);
    expect(getProfile('agent')?.artifacts).toContain('self-mod');
    expect(getProfile('nope')).toBeUndefined();
  });

  it('validates device constraints', () => {
    const device = getProfile('device')!;
    expect(validateProfile(device)).toEqual({ valid: true, errors: [] });
    expect(validateProfile({ ...device, requiresLM: true }).valid).toBe(false);
    expect(validateProfile({ ...device, oracles: ['lm'] }).valid).toBe(false);
    expect(validateProfile(getProfile('agent')!)).toEqual({ valid: true, errors: [] });
  });

  it('merges with union+budget semantics', () => {
    const merged = mergeProfiles(getProfile('logic')!, {
      faculties: ['grounding'],
      budget: { maxDepth: 7 },
    });
    expect(merged.faculties).toContain('grounding');
    expect(merged.faculties).toContain('inference');
    expect(merged.budget.maxDepth).toBe(7);
    expect(merged.budget.fuelBudget).toBe(10000);
  });

  it('renders the JSON schema surface', () => {
    const schema = profileToJSONSchema('logic') as {
      title: string;
      properties: { kind: { const: string } };
    };
    expect(schema.title).toBe('Logic');
    expect(schema.properties.kind.const).toBe('logic');
  });
});

describe('instantiateProfile', () => {
  it('filters the faculty registry to the profile faculties', () => {
    const logic = instantiateProfile(getProfile('logic')!);
    expect(logic.faculties.get('inference')).toBeDefined();
    expect(logic.faculties.get('governance')).toBeUndefined();

    const agent = instantiateProfile(getProfile('agent')!);
    expect(agent.faculties.get('governance')).toBeDefined();
  });

  it('device/logic instances carry no LM oracles', () => {
    for (const id of ['logic', 'device'] as const) {
      const instance = instantiateProfile(getProfile(id)!);
      expect(instance.oracles.get('lm.generateText')).toBeUndefined();
    }
  });

  it('empty profile is legal (zero faculties)', () => {
    const empty: ProfileArtifact = {
      id: 'empty',
      name: 'Empty',
      description: '',
      requiresLM: false,
      faculties: [],
      oracles: [],
      artifacts: [],
      budget: {},
    };
    const instance = instantiateProfile(empty);
    expect(instance.faculties.getAll()).toEqual([]);
  });

  it('instances are isolated (no shared registry state)', () => {
    const a = instantiateProfile(getProfile('agent')!);
    const b = instantiateProfile(getProfile('agent')!);
    expect(a.faculties).not.toBe(b.faculties);
    expect(a.env).not.toBe(b.env);
  });
});
