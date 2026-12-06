import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { TokenComponent, tokenPropsSchema, tokenSpec, tokenStateSchema } from './token.js';

describe('token component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = tokenPropsSchema.parse({});
      expect(props.category).toBe('color');
      expect(props.name).toBe('');
      expect(props.value).toBe('');
      expect(props.prefix).toBe('--sg');
      expect(props.format).toBe('css-var');
      expect(props.variant).toBe('inline');
      expect(props.copyable).toBe(false);
      expect(props.showValue).toBe(true);
    });

    it('parses custom props', () => {
      const props = tokenPropsSchema.parse({
        category: 'spacing',
        name: 'space-4',
        value: '1rem',
        format: 'scss',
        copyable: true,
      });
      expect(props.category).toBe('spacing');
      expect(props.name).toBe('space-4');
      expect(props.value).toBe('1rem');
      expect(props.format).toBe('scss');
      expect(props.copyable).toBe(true);
    });

    it('rejects invalid categories', () => {
      expect(tokenPropsSchema.safeParse({ category: 'animation' }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives the CSS variable name', () => {
      expect(tokenSpec.derived.cssName({ prefix: '--sg', name: 'color-primary' })).toBe(
        '--sg-color-primary'
      );
      expect(tokenSpec.derived.cssName({ prefix: '--', name: 'space-4' })).toBe('--space-4');
    });

    it('derives display value from format', () => {
      const props = { prefix: '--sg', name: 'color-primary', value: '#fff', format: 'css-var' };
      expect(tokenSpec.derived.displayValue(props)).toBe('var(--sg-color-primary)');
      const raw = { ...props, format: 'raw' };
      expect(tokenSpec.derived.displayValue(raw)).toBe('#fff');
    });

    it('derives emptiness', () => {
      expect(tokenSpec.derived.isEmpty({ name: '', value: '' })).toBe(true);
      expect(tokenSpec.derived.isEmpty({ name: 'a', value: '' })).toBe(false);
      expect(tokenSpec.derived.isEmpty({ name: '', value: '1rem' })).toBe(false);
    });
  });

  describe('component contract', () => {
    it('exposes the expected capabilities', () => {
      const names = Object.keys(TokenComponent.capabilities);
      expect(names).toEqual(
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
      expect(TokenComponent.ai.purpose).toBeTruthy();
      expect(TokenComponent.ai.variants.length).toBeGreaterThan(0);
      expect(TokenComponent.ai.antiPatterns.length).toBeGreaterThan(0);
      expect(TokenComponent.ai.complexity).toBe('simple');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(TokenComponent);
      expect(registry.getComponent('token')).toBe(TokenComponent);
    });
  });
});
