import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import {
  SurfaceOverlayComponent,
  surfaceOverlayPropsSchema,
  surfaceOverlaySpec,
} from './surface-overlay.js';

describe('surface-overlay component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = surfaceOverlayPropsSchema.parse({});
      expect(props.side).toBe('right');
      expect(props.size).toBe('320px');
      expect(props.modal).toBe(false);
      expect(props.dismissible).toBe(true);
      expect(props.backdrop).toBe(true);
      expect(props.persistKey).toBe('');
    });

    it('rejects unknown sides', () => {
      expect(surfaceOverlayPropsSchema.safeParse({ side: 'center' }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives open, modal, and backdrop flags', () => {
      expect(surfaceOverlaySpec.derived.isOpen({ open: true })).toBe(true);
      expect(surfaceOverlaySpec.derived.isModal({ modal: true })).toBe(true);
      expect(surfaceOverlaySpec.derived.hasBackdrop({ modal: true, backdrop: true })).toBe(true);
      expect(surfaceOverlaySpec.derived.hasBackdrop({ modal: false, backdrop: true })).toBe(false);
    });

    it('derives persistence and orientation flags', () => {
      expect(surfaceOverlaySpec.derived.isPersistent({ persistKey: 'panel' })).toBe(true);
      expect(surfaceOverlaySpec.derived.isPersistent({})).toBe(false);
      expect(surfaceOverlaySpec.derived.isVertical({ side: 'bottom' })).toBe(true);
      expect(surfaceOverlaySpec.derived.isVertical({ side: 'left' })).toBe(false);
      expect(surfaceOverlaySpec.derived.transformOrigin({ side: 'left' })).toBe('left');
    });
  });

  describe('component contract', () => {
    it('exposes interactive, layouting, and persisting capabilities', () => {
      expect(Object.keys(SurfaceOverlayComponent.capabilities)).toEqual(
        expect.arrayContaining([
          'interactive',
          'layouting',
          'persisting',
          'animating',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints', () => {
      expect(SurfaceOverlayComponent.ai.purpose).toBeTruthy();
      expect(SurfaceOverlayComponent.ai.related).toContain('focus');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(SurfaceOverlayComponent);
      expect(registry.getComponent('surface-overlay')).toBe(SurfaceOverlayComponent);
    });
  });
});
