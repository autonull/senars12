import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { AspectsComponent, aspectsPropsSchema, aspectsSpec } from './aspects.js';

const aspects = [
  { id: 'a', name: 'Attention', kind: 'cognitive', weight: 0.8, enabled: true },
  { id: 'b', name: 'Memory', kind: 'cognitive', weight: 0.4, enabled: false },
  { id: 'c', name: 'Affect', kind: 'social', weight: 0.6, enabled: true },
];

describe('aspects component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = aspectsPropsSchema.parse({});
      expect(props.aspects).toEqual([]);
      expect(props.taxonomy).toBe('mixed');
      expect(props.groupBy).toBe('kind');
      expect(props.sort).toBe('weight');
    });

    it('parses aspect defaults', () => {
      const props = aspectsPropsSchema.parse({ aspects: [{ id: 'x', name: 'Salience' }] });
      expect(props.aspects[0]?.kind).toBe('cognitive');
      expect(props.aspects[0]?.weight).toBe(0.5);
      expect(props.aspects[0]?.enabled).toBe(true);
    });

    it('rejects out-of-range weights', () => {
      expect(
        aspectsPropsSchema.safeParse({ aspects: [{ id: 'x', name: 'X', weight: 2 }] }).success
      ).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives enabled aspects and counts', () => {
      expect(aspectsSpec.derived.aspectCount({ aspects })).toBe(3);
      expect(aspectsSpec.derived.enabledCount({ aspects })).toBe(2);
      expect(
        aspectsSpec.derived.enabledAspects({ aspects })?.map((a: { id: string }) => a.id)
      ).toEqual(['a', 'c']);
      expect(aspectsSpec.derived.activeAspect({ aspects }, { active: 'b' })?.id).toBe('b');
    });

    it('sums only enabled weights', () => {
      expect(aspectsSpec.derived.totalWeight({ aspects })).toBeCloseTo(1.4);
    });

    it('groups by kind and by enabled state', () => {
      expect(Object.keys(aspectsSpec.derived.grouped({ aspects, groupBy: 'kind' }))).toEqual([
        'cognitive',
        'social',
      ]);
      expect(aspectsSpec.derived.grouped({ aspects, groupBy: 'enabled' }).enabled).toHaveLength(2);
      expect(aspectsSpec.derived.grouped({ aspects, groupBy: 'none' }).all).toHaveLength(3);
    });
  });

  describe('component contract', () => {
    it('exposes data-driven, interactive, and layouting capabilities', () => {
      expect(Object.keys(AspectsComponent.capabilities)).toEqual(
        expect.arrayContaining(['data-driven', 'schema', 'interactive', 'layouting', 'ai-enabling'])
      );
    });

    it('provides AI hints', () => {
      expect(AspectsComponent.ai.variants).toContain('cognitive');
      expect(AspectsComponent.ai.related).toContain('hud');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(AspectsComponent);
      expect(registry.getComponent('aspects')).toBe(AspectsComponent);
    });
  });
});
