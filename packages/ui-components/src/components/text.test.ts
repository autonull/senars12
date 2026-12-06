import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import {
  TextComponent,
  textEventsSchema,
  textPropsSchema,
  textSpec,
  textStateSchema,
} from './text.js';

describe('text component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = textPropsSchema.parse({});
      expect(props.as).toBe('p');
      expect(props.variant).toBe('body');
      expect(props.size).toBe('md');
      expect(props.weight).toBe('normal');
      expect(props.align).toBe('start');
      expect(props.truncate).toBe(false);
      expect(props.content).toBe('');
      expect(props.ariaHidden).toBe(false);
    });

    it('parses custom props', () => {
      const props = textPropsSchema.parse({
        as: 'h2',
        content: 'Hello',
        variant: 'heading',
        size: '2xl',
        align: 'center',
        truncate: true,
        clamp: 3,
      });
      expect(props.as).toBe('h2');
      expect(props.content).toBe('Hello');
      expect(props.clamp).toBe(3);
    });

    it('rejects invalid element types', () => {
      const result = textPropsSchema.safeParse({ as: 'article' });
      expect(result.success).toBe(false);
    });

    it('rejects non-positive clamp', () => {
      const result = textPropsSchema.safeParse({ clamp: 0 });
      expect(result.success).toBe(false);
    });

    it('applies state defaults', () => {
      const state = textStateSchema.parse({});
      expect(state.focused).toBe(false);
      expect(state.hovered).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives isEmpty from content', () => {
      expect(textSpec.derived.isEmpty({ content: '' })).toBe(true);
      expect(textSpec.derived.isEmpty({ content: 'a' })).toBe(false);
    });

    it('derives hasClamp only for numeric clamp', () => {
      expect(textSpec.derived.hasClamp({ clamp: 2 })).toBe(true);
      expect(textSpec.derived.hasClamp({})).toBe(false);
    });

    it('derives heading level for heading elements', () => {
      expect(textSpec.derived.headingLevel({ as: 'h1' })).toBe(1);
      expect(textSpec.derived.headingLevel({ as: 'h6' })).toBe(6);
      expect(textSpec.derived.headingLevel({ as: 'p' })).toBe(0);
    });
  });

  describe('component contract', () => {
    it('exposes the expected capabilities', () => {
      const names = Object.keys(TextComponent.capabilities);
      expect(names).toEqual(
        expect.arrayContaining([
          'theming',
          'layouting',
          'internationalizing',
          'accessibilizing',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints for every component requirement', () => {
      expect(TextComponent.ai.purpose).toBeTruthy();
      expect(TextComponent.ai.variants.length).toBeGreaterThan(0);
      expect(TextComponent.ai.patterns.length).toBeGreaterThan(0);
      expect(TextComponent.ai.antiPatterns.length).toBeGreaterThan(0);
      expect(TextComponent.ai.complexity).toBe('simple');
      expect(TextComponent.ai.performance.bundleSize).toBe('small');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(TextComponent);
      expect(registry.getComponent('text')).toBe(TextComponent);
    });

    it('supports composition via the spec schemas', () => {
      expect(textSpec.props).toBe(textPropsSchema);
      expect(textSpec.state).toBe(textStateSchema);
      expect(textSpec.events).toBe(textEventsSchema);
    });
  });
});
