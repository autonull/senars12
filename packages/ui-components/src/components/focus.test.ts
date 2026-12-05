import { describe, it, expect } from 'vitest';
import { FocusComponent, focusSpec, focusPropsSchema } from './focus.js';
import { ComponentRegistry } from '../core/registry.js';

describe('focus component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = focusPropsSchema.parse({});
      expect(props.scope).toBe('self');
      expect(props.trap).toBe(false);
      expect(props.restore).toBe(true);
      expect(props.autoFocus).toBe(false);
    });

    it('rejects unsupported scopes', () => {
      expect(focusPropsSchema.safeParse({ scope: 'document' }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives trapping', () => {
      expect(focusSpec.derived.isTrapped({ trap: true })).toBe(true);
      expect(focusSpec.derived.isTrapped({})).toBe(false);
    });

    it('derives scoping and restore', () => {
      expect(focusSpec.derived.isScoped({ scope: 'workspace' })).toBe(true);
      expect(focusSpec.derived.isScoped({ scope: 'global' })).toBe(false);
      expect(focusSpec.derived.shouldRestore({ restore: true })).toBe(true);
      expect(focusSpec.derived.shouldRestore({ restore: false })).toBe(false);
    });

    it('derives custom scope', () => {
      expect(focusSpec.derived.isCustom({ scope: 'custom' })).toBe(true);
      expect(focusSpec.derived.isCustom({ scope: 'self' })).toBe(false);
    });

    it('provides a default selector', () => {
      expect(focusSpec.derived.selector({})).toContain('button');
      expect(focusSpec.derived.selector({})).toContain('input');
    });
  });

  describe('component contract', () => {
    it('exposes the expected capabilities', () => {
      expect(Object.keys(FocusComponent.capabilities)).toEqual(
        expect.arrayContaining([
          'theming',
          'layouting',
          'interactive',
          'internationalizing',
          'accessibilizing',
          'data-driven',
          'schema',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints', () => {
      expect(FocusComponent.ai.purpose).toBeTruthy();
      expect(FocusComponent.ai.complexity).toBe('medium');
      expect(FocusComponent.ai.accessibility.keyboardSupport).toBe(true);
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(FocusComponent);
      expect(registry.getComponent('focus')).toBe(FocusComponent);
    });
  });
});
