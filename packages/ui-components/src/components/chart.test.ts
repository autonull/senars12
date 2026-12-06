import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { ChartComponent, chartPropsSchema, chartSpec, chartStateSchema } from './chart.js';

describe('chart component', () => {
  const sampleData = [
    { label: 'A', value: 10 },
    { label: 'B', value: 30 },
    { label: 'C', value: 20 },
  ];

  describe('schemas', () => {
    it('applies defaults', () => {
      const props = chartPropsSchema.parse({});
      expect(props.type).toBe('bar');
      expect(props.data).toEqual([]);
      expect(props.showLegend).toBe(true);
      expect(props.showTooltip).toBe(true);
      expect(props.showGrid).toBe(true);
      expect(props.stacked).toBe(false);
      expect(props.animate).toBe(true);
    });

    it('parses sample data', () => {
      const props = chartPropsSchema.parse({ type: 'pie', data: sampleData });
      expect(props.type).toBe('pie');
      expect(props.data).toHaveLength(3);
    });

    it('rejects unsupported chart types', () => {
      expect(chartPropsSchema.safeParse({ type: 'radar' }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('reports emptiness', () => {
      expect(chartSpec.derived.isEmpty({ data: [] })).toBe(true);
      expect(chartSpec.derived.isEmpty({ data: sampleData })).toBe(false);
    });

    it('computes extrema and total', () => {
      expect(chartSpec.derived.maxValue({ data: sampleData })).toBe(30);
      expect(chartSpec.derived.minValue({ data: sampleData })).toBe(10);
      expect(chartSpec.derived.total({ data: sampleData })).toBe(60);
    });

    it('extracts labels and values', () => {
      expect(chartSpec.derived.labels({ data: sampleData })).toEqual(['A', 'B', 'C']);
      expect(chartSpec.derived.values({ data: sampleData })).toEqual([10, 30, 20]);
    });

    it('handles empty data gracefully', () => {
      expect(chartSpec.derived.maxValue({ data: [] })).toBe(0);
      expect(chartSpec.derived.total({ data: [] })).toBe(0);
    });
  });

  describe('component contract', () => {
    it('exposes the expected capabilities', () => {
      expect(Object.keys(ChartComponent.capabilities)).toEqual(
        expect.arrayContaining([
          'theming',
          'layouting',
          'interactive',
          'internationalizing',
          'accessibilizing',
          'rendering',
          'data-driven',
          'schema',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints', () => {
      expect(ChartComponent.ai.purpose).toBeTruthy();
      expect(ChartComponent.ai.variants.length).toBeGreaterThan(0);
      expect(ChartComponent.ai.complexity).toBe('complex');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(ChartComponent);
      expect(registry.getComponent('chart')).toBe(ChartComponent);
    });
  });
});
