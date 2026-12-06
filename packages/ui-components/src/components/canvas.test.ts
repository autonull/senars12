import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { CanvasComponent, canvasPropsSchema, canvasSpec } from './canvas.js';

describe('canvas component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = canvasPropsSchema.parse({});
      expect(props.projection).toBe('2d');
      expect(props.backend).toBe('canvas');
      expect(props.width).toBe('100%');
      expect(props.height).toBe('320px');
      expect(props.fit).toBe('contain');
      expect(props.pixelRatio).toBe(1);
      expect(props.antialias).toBe(true);
    });

    it('rejects unsupported projections', () => {
      expect(canvasPropsSchema.safeParse({ projection: '4d' }).success).toBe(false);
    });

    it('rejects excessive pixel ratios', () => {
      expect(canvasPropsSchema.safeParse({ pixelRatio: 5 }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives projection flags', () => {
      expect(canvasSpec.derived.is3D({ projection: '3d' })).toBe(true);
      expect(canvasSpec.derived.is3D({ projection: '2d' })).toBe(false);
      expect(canvasSpec.derived.isFractal({ projection: 'fractal' })).toBe(true);
    });

    it('derives backend flags', () => {
      expect(canvasSpec.derived.isWebGL({ backend: 'webgl' })).toBe(true);
      expect(canvasSpec.derived.isWebGL({ backend: 'three' })).toBe(true);
      expect(canvasSpec.derived.isWebGL({ backend: 'canvas' })).toBe(false);
    });

    it('derives fallback and aspect labels', () => {
      expect(canvasSpec.derived.hasFallback({ fallback: 'WebGL unavailable' })).toBe(true);
      expect(canvasSpec.derived.hasFallback({})).toBe(false);
      expect(canvasSpec.derived.aspectLabel({ projection: '3d' })).toBe('3D');
      expect(canvasSpec.derived.aspectLabel({ projection: 'fractal' })).toBe('Fractal');
      expect(canvasSpec.derived.aspectLabel({ projection: '2d' })).toBe('2D');
    });
  });

  describe('component contract', () => {
    it('exposes the expected capabilities', () => {
      expect(Object.keys(CanvasComponent.capabilities)).toEqual(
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
      expect(CanvasComponent.ai.purpose).toBeTruthy();
      expect(CanvasComponent.ai.complexity).toBe('complex');
      expect(CanvasComponent.ai.performance.bundleSize).toBe('large');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(CanvasComponent);
      expect(registry.getComponent('canvas')).toBe(CanvasComponent);
    });
  });
});
