import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { CodeComponent, codePropsSchema, codeSpec, codeStateSchema } from './code.js';

describe('code component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = codePropsSchema.parse({});
      expect(props.code).toBe('');
      expect(props.language).toBe('text');
      expect(props.lineNumbers).toBe(true);
      expect(props.startLine).toBe(1);
      expect(props.highlight).toEqual([]);
      expect(props.copyable).toBe(false);
      expect(props.wrap).toBe(false);
      expect(props.tabSize).toBe(2);
    });

    it('parses custom props', () => {
      const props = codePropsSchema.parse({
        code: 'const x = 1;\nconst y = 2;',
        language: 'typescript',
        filename: 'example.ts',
        highlight: [2],
        copyable: true,
        maxHeight: '20rem',
      });
      expect(props.language).toBe('typescript');
      expect(props.highlight).toEqual([2]);
      expect(props.copyable).toBe(true);
    });

    it('rejects out-of-range tabSize', () => {
      expect(codePropsSchema.safeParse({ tabSize: 0 }).success).toBe(false);
      expect(codePropsSchema.safeParse({ tabSize: 9 }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('splits lines', () => {
      const result = codeSpec.derived.lines({ code: 'a\nb\nc' }) as string[];
      expect(result).toEqual(['a', 'b', 'c']);
    });

    it('handles empty code', () => {
      expect(codeSpec.derived.lines({ code: '' })).toEqual([]);
      expect(codeSpec.derived.lineCount({ code: '' })).toBe(0);
    });

    it('counts lines', () => {
      expect(codeSpec.derived.lineCount({ code: 'a\nb\nc' })).toBe(3);
    });

    it('detects a filename', () => {
      expect(codeSpec.derived.hasFilename({ filename: 'a.ts' })).toBe(true);
      expect(codeSpec.derived.hasFilename({})).toBe(false);
    });

    it('checks highlight membership and ranges', () => {
      const lineIsHighlighted = codeSpec.derived.isHighlighted({
        highlight: [2],
        highlightRange: { from: 5, to: 7 },
      }) as (line: number) => boolean;
      expect(lineIsHighlighted(2)).toBe(true);
      expect(lineIsHighlighted(5)).toBe(true);
      expect(lineIsHighlighted(6)).toBe(true);
      expect(lineIsHighlighted(1)).toBe(false);
      expect(lineIsHighlighted(8)).toBe(false);
    });
  });

  describe('component contract', () => {
    it('exposes the expected capabilities', () => {
      expect(Object.keys(CodeComponent.capabilities)).toEqual(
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
      expect(CodeComponent.ai.purpose).toBeTruthy();
      expect(CodeComponent.ai.patterns.length).toBeGreaterThan(0);
      expect(CodeComponent.ai.complexity).toBe('medium');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(CodeComponent);
      expect(registry.getComponent('code')).toBe(CodeComponent);
    });
  });
});
