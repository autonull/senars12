import { beforeEach, describe, expect, it } from 'vitest';
import { forgeConcepts, recordSelection } from '../../src/concept-forge.js';
import { ExtensionRegistry } from '../../src/extension-registry.js';
import { migrateToLatest, registerObserveMigrations } from '../../src/migrations.js';

describe('ExtensionRegistry', () => {
  let registry: ExtensionRegistry;

  beforeEach(() => {
    registry = new ExtensionRegistry();
  });

  it('registers and retrieves check extensions', () => {
    registry.registerCheck({
      kind: 'validator',
      expectationId: 'custom_check',
      run: () => ({
        checkId: 'validator:custom_check',
        kind: 'validator',
        passed: true,
        score: 1,
        details: 'ok',
      }),
    });
    const ext = registry.getCheckExtension('validator', 'custom_check');
    expect(ext).toBeDefined();
    expect(ext?.expectationId).toBe('custom_check');
    expect(registry.getAllCheckExtensions()).toHaveLength(1);
  });

  it('registers and retrieves repair generators', () => {
    registry.registerRepairGenerator({
      signature: 'unmet-expectation:validator:custom',
      generate: () => [],
    });
    expect(registry.getRepairGenerator('unmet-expectation:validator:custom')).toBeDefined();
    expect(registry.getAllRepairGenerators()).toHaveLength(1);
  });

  it('registers program generators', () => {
    registry.registerProgramGenerator({
      profile: 'custom_profile',
      generate: () => ({}) as any,
    });
    expect(registry.getProgramGenerator('custom_profile')).toBeDefined();
  });

  it('validates capabilities — reports missing required', () => {
    registry.registerCapability('lm', () => ({}));
    const program = { name: 'p', capabilities: [{ name: 'lm' }, { name: 'missing_cap' }] } as any;
    const result = registry.validateCapabilities(program);
    expect(result.valid).toBe(false);
    expect(result.missing).toEqual(['missing_cap']);
  });

  it('treats optional capabilities as non-blocking', () => {
    const program = { name: 'p', capabilities: [{ name: 'missing_cap', optional: true }] } as any;
    expect(registry.validateCapabilities(program).valid).toBe(true);
  });

  it('reports accurate stats', () => {
    registry.registerCheck({ kind: 'stall', expectationId: 'a', run: () => ({}) as any });
    registry.registerCapability('x', () => ({}));
    const stats = registry.getStats();
    expect(stats.checks).toBe(1);
    expect(stats.capabilities).toBe(1);
  });
});

describe('Schema migrations', () => {
  let registry: ExtensionRegistry;

  beforeEach(() => {
    registry = new ExtensionRegistry();
    registerObserveMigrations(registry);
  });

  it('migrates RepairTask v1 → v2 adding status', () => {
    const v1 = { taskId: 't1', findings: [] };
    const migrated = migrateToLatest(registry, 'RepairTask', v1);
    expect(migrated.status).toBe('open');
    expect(migrated._version).toBe(2);
    expect(migrated.taskId).toBe('t1');
  });

  it('preserves existing status on migration', () => {
    const v1 = { taskId: 't1', status: 'promoted' };
    const migrated = migrateToLatest(registry, 'RepairTask', v1);
    expect(migrated.status).toBe('promoted');
  });

  it('migrates ProgramConfig adding capabilities', () => {
    const migrated = migrateToLatest(registry, 'ProgramConfig', { name: 'p' });
    expect(migrated.capabilities).toEqual([]);
    expect(migrated._version).toBe(2);
  });

  it('is idempotent — migrating twice keeps version', () => {
    const v1 = { taskId: 't1' };
    const once = migrateToLatest(registry, 'RepairTask', v1);
    const twice = migrateToLatest(registry, 'RepairTask', once);
    expect(twice._version).toBe(2);
    expect(twice.status).toBe('open');
  });
});

describe('Concept Forge', () => {
  it('produces inheritance interpretations for "X is Y"', async () => {
    const result = await forgeConcepts({ ambiguousText: 'bird is animal' });
    const ids = result.interpretations.map((i) => i.id);
    expect(ids).toContain('inheritance');
    const inheritance = result.interpretations.find((i) => i.id === 'inheritance')!;
    expect(inheritance.narsese).toBe('(bird --> animal).');
    expect(inheritance.term.op).toBe('-->');
  });

  it('produces implication interpretations for "X causes Y"', async () => {
    const result = await forgeConcepts({ ambiguousText: 'rain causes flood' });
    const implication = result.interpretations.find((i) => i.id === 'implication')!;
    expect(implication).toBeDefined();
    expect(implication.term.op).toBe('==>');
  });

  it('produces question interpretations for "what is X"', async () => {
    const result = await forgeConcepts({ ambiguousText: 'what is gravity' });
    const ids = result.interpretations.map((i) => i.id);
    expect(ids).toContain('question-inheritance');
    expect(ids).toContain('question-implication');
  });

  it('all interpretations parse to valid terms', async () => {
    for (const text of [
      'cat is animal',
      'smoke causes fire',
      'car has wheel',
      '(cat --> animal)',
    ]) {
      const result = await forgeConcepts({ ambiguousText: text });
      expect(result.interpretations.length).toBeGreaterThan(0);
      for (const interp of result.interpretations) {
        expect(interp.term).toBeDefined();
        expect(interp.term.op).toBeDefined();
      }
    }
  });

  it('sorts interpretations by descending confidence', async () => {
    const result = await forgeConcepts({ ambiguousText: 'bird is animal' });
    const confidences = result.interpretations.map((i) => i.confidence);
    const sorted = [...confidences].sort((a, b) => b - a);
    expect(confidences).toEqual(sorted);
  });

  it('records selection and sends RLFP rewards', async () => {
    const result = await forgeConcepts({ ambiguousText: 'bird is animal' });
    const rewards: Array<{ reward: number; id: string }> = [];
    const mockRlfp = { reward: (r: number, id: string) => rewards.push({ reward: r, id }) };

    await recordSelection(result, 0, mockRlfp);

    expect(result.selectedIndex).toBe(0);
    expect(rewards.length).toBe(result.interpretations.length);
    // First reward is positive (selected), rest negative
    expect(rewards[0].reward).toBeGreaterThan(0);
    expect(rewards.slice(1).every((r) => r.reward < 0)).toBe(true);
  });

  it('handles direct Narsese passthrough', async () => {
    const result = await forgeConcepts({ ambiguousText: '(cat --> animal).' });
    expect(result.interpretations.length).toBeGreaterThan(0);
    expect(result.interpretations[0].term.op).toBe('-->');
  });
});
