import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { Canvas3DComponent, canvas3dPropsSchema, canvas3dSpec } from './canvas3d.js';

describe('canvas3d component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = canvas3dPropsSchema.parse({});
      expect(props.backend).toBe('three');
      expect(props.camera).toBe('perspective');
      expect(props.fov).toBe(50);
      expect(props.shadows).toBe(false);
      expect(props.toneMapping).toBe('aces');
      expect(props.height).toBe('480px');
    });

    it('rejects invalid fov and camera', () => {
      expect(canvas3dPropsSchema.safeParse({ fov: 180 }).success).toBe(false);
      expect(canvas3dPropsSchema.safeParse({ camera: 'fisheye' }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives readiness and fallback flags', () => {
      expect(canvas3dSpec.derived.isReady({ ready: true, failed: false })).toBe(true);
      expect(canvas3dSpec.derived.isReady({ ready: true, failed: true })).toBe(false);
      expect(canvas3dSpec.derived.hasFallback({ fallback: 'No WebGL' })).toBe(true);
      expect(canvas3dSpec.derived.hasFallback({})).toBe(false);
    });

    it('derives camera and budget flags', () => {
      expect(canvas3dSpec.derived.usesPerspective({ camera: 'perspective' })).toBe(true);
      expect(canvas3dSpec.derived.usesPerspective({ camera: 'orthographic' })).toBe(false);
      expect(canvas3dSpec.derived.usesShadows({ shadows: true })).toBe(true);
      expect(canvas3dSpec.derived.drawCallBudget({ drawCalls: 900 })).toBe('over');
      expect(canvas3dSpec.derived.drawCallBudget({ drawCalls: 120 })).toBe('ok');
    });
  });

  describe('component contract', () => {
    it('exposes rendering, interactive, and animating capabilities', () => {
      expect(Object.keys(Canvas3DComponent.capabilities)).toEqual(
        expect.arrayContaining([
          'theming',
          'layouting',
          'interactive',
          'rendering',
          'animating',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints', () => {
      expect(Canvas3DComponent.ai.purpose).toBeTruthy();
      expect(Canvas3DComponent.ai.complexity).toBe('complex');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(Canvas3DComponent);
      expect(registry.getComponent('canvas3d')).toBe(Canvas3DComponent);
    });
  });
});
