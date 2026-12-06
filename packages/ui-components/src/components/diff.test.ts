import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { DiffComponent, diffPropsSchema, diffSpec } from './diff.js';

describe('diff component', () => {
  const sampleHunks = [
    {
      header: '@@ -1,3 +1,4 @@',
      lines: [
        { type: 'context', content: 'a', oldLineNumber: 1, newLineNumber: 1 },
        { type: 'remove', content: 'b', oldLineNumber: 2 },
        { type: 'add', content: 'b2', newLineNumber: 2 },
        { type: 'add', content: 'b3', newLineNumber: 3 },
        { type: 'context', content: 'c', oldLineNumber: 3, newLineNumber: 4 },
      ],
    },
  ];

  describe('schemas', () => {
    it('applies defaults', () => {
      const props = diffPropsSchema.parse({});
      expect(props.hunks).toEqual([]);
      expect(props.language).toBe('text');
      expect(props.view).toBe('unified');
      expect(props.showLineNumbers).toBe(true);
      expect(props.wrap).toBe(false);
      expect(props.collapsed).toBe(false);
    });

    it('parses sample hunks', () => {
      const props = diffPropsSchema.parse({ hunks: sampleHunks });
      expect(props.hunks).toHaveLength(1);
      expect(props.hunks[0].lines).toHaveLength(5);
    });

    it('rejects unknown line types', () => {
      const result = diffPropsSchema.safeParse({
        hunks: [{ lines: [{ type: 'modify', content: 'x' }] }],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('spec', () => {
    it('reports emptiness', () => {
      expect(diffSpec.derived.isEmpty({ hunks: [] })).toBe(true);
      expect(diffSpec.derived.isEmpty({ hunks: sampleHunks })).toBe(false);
    });

    it('counts additions and deletions', () => {
      expect(diffSpec.derived.additions({ hunks: sampleHunks })).toBe(2);
      expect(diffSpec.derived.deletions({ hunks: sampleHunks })).toBe(1);
    });

    it('detects split view and filename', () => {
      expect(diffSpec.derived.isSplit({ view: 'split' })).toBe(true);
      expect(diffSpec.derived.isSplit({ view: 'unified' })).toBe(false);
      expect(diffSpec.derived.hasFilename({ filename: 'a.ts' })).toBe(true);
      expect(diffSpec.derived.hasFilename({})).toBe(false);
    });
  });

  describe('component contract', () => {
    it('exposes the expected capabilities', () => {
      expect(Object.keys(DiffComponent.capabilities)).toEqual(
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
      expect(DiffComponent.ai.purpose).toBeTruthy();
      expect(DiffComponent.ai.complexity).toBe('medium');
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(DiffComponent);
      expect(registry.getComponent('diff')).toBe(DiffComponent);
    });
  });
});
