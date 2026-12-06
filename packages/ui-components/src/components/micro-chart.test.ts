import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { MicroChartComponent, microChartPropsSchema, microChartSpec } from './micro-chart.js';

describe('micro-chart component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = microChartPropsSchema.parse({});
      expect(props.type).toBe('line');
      expect(props.data).toEqual([]);
      expect(props.width).toBe(80);
      expect(props.height).toBe(24);
      expect(props.variant).toBe('auto');
      expect(props.showTrend).toBe(true);
      expect(props.showLast).toBe(false);
    });

    it('rejects non-positive dimensions', () => {
      expect(microChartPropsSchema.safeParse({ width: 0 }).success).toBe(false);
      expect(microChartPropsSchema.safeParse({ height: -1 }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('reports emptiness for fewer than 2 points', () => {
      expect(microChartSpec.derived.isEmpty({ data: [] })).toBe(true);
      expect(microChartSpec.derived.isEmpty({ data: [1] })).toBe(true);
      expect(microChartSpec.derived.isEmpty({ data: [1, 2] })).toBe(false);
    });

    it('computes extrema', () => {
      expect(microChartSpec.derived.minValue({ data: [3, 1, 4, 2] })).toBe(1);
      expect(microChartSpec.derived.maxValue({ data: [3, 1, 4, 2] })).toBe(4);
    });

    it('computes trend and last', () => {
      expect(microChartSpec.derived.trend({ data: [1, 2, 3, 5] })).toBe(4);
      expect(microChartSpec.derived.trend({ data: [5, 4] })).toBe(-1);
      expect(microChartSpec.derived.trend({ data: [1] })).toBe(0);
      expect(microChartSpec.derived.last({ data: [1, 2, 9] })).toBe(9);
    });

    it('coerces non-numeric values', () => {
      expect(microChartSpec.derived.values({ data: [1, '2' as unknown as number, 3] })).toEqual([
        1, 2, 3,
      ]);
    });
  });

  describe('component contract', () => {
    it('exposes the expected capabilities', () => {
      expect(Object.keys(MicroChartComponent.capabilities)).toEqual(
        expect.arrayContaining([
          'theming',
          'layouting',
          'internationalizing',
          'accessibilizing',
          'data-driven',
          'schema',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints', () => {
      expect(MicroChartComponent.ai.purpose).toBeTruthy();
      expect(MicroChartComponent.ai.complexity).toBe('simple');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(MicroChartComponent);
      expect(registry.getComponent('micro-chart')).toBe(MicroChartComponent);
    });
  });
});
