import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { Canvas2DComponent, canvas2dPropsSchema, canvas2dSpec } from './canvas2d.js';

describe('canvas2d component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = canvas2dPropsSchema.parse({});
      expect(props.backend).toBe('canvas');
      expect(props.mode).toBe('draw');
      expect(props.tool).toBe('select');
      expect(props.brush).toEqual({ color: '#3b82f6', size: 2, opacity: 1 });
      expect(props.grid).toBe(true);
      expect(props.snap).toBe(8);
    });

    it('rejects unknown tools and out-of-range opacity', () => {
      expect(canvas2dPropsSchema.safeParse({ tool: 'spray' }).success).toBe(false);
      expect(canvas2dPropsSchema.safeParse({ brush: { opacity: 2 } }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives readiness and mode flags', () => {
      expect(canvas2dSpec.derived.isReady({ ready: true, failed: false })).toBe(true);
      expect(canvas2dSpec.derived.isDrawMode({ mode: 'annotate' })).toBe(true);
      expect(canvas2dSpec.derived.isDrawMode({ mode: 'plot' })).toBe(false);
      expect(canvas2dSpec.derived.coordinateSpace({ mode: 'plot' })).toBe('data');
      expect(canvas2dSpec.derived.coordinateSpace({ mode: 'draw' })).toBe('canvas');
    });

    it('derives grid and brush flags', () => {
      expect(canvas2dSpec.derived.isGridEnabled({ grid: true })).toBe(true);
      expect(canvas2dSpec.derived.hasBrush({ brush: { size: 0 } })).toBe(false);
      expect(canvas2dSpec.derived.hasBrush({ brush: { size: 4 } })).toBe(true);
    });
  });

  describe('component contract', () => {
    it('exposes rendering, interactive, and layouting capabilities', () => {
      expect(Object.keys(Canvas2DComponent.capabilities)).toEqual(
        expect.arrayContaining(['theming', 'layouting', 'interactive', 'rendering', 'ai-enabling'])
      );
    });

    it('provides AI hints', () => {
      expect(Canvas2DComponent.ai.purpose).toBeTruthy();
      expect(Canvas2DComponent.ai.performance.bundleSize).toBe('medium');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(Canvas2DComponent);
      expect(registry.getComponent('canvas2d')).toBe(Canvas2DComponent);
    });
  });
});
