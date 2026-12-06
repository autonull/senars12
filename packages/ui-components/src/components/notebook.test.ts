import { describe, expect, it } from 'vitest';
import { ComponentRegistry } from '../core/registry.js';
import { NotebookComponent, notebookPropsSchema, notebookSpec } from './notebook.js';

describe('notebook component', () => {
  describe('schemas', () => {
    it('applies defaults', () => {
      const props = notebookPropsSchema.parse({});
      expect(props.cells).toEqual([]);
      expect(props.kernel).toBe('javascript');
      expect(props.executionMode).toBe('manual');
      expect(props.readOnly).toBe(false);
      expect(props.collaborative).toBe(false);
    });

    it('parses cells with defaults', () => {
      const props = notebookPropsSchema.parse({ cells: [{ id: 'c1', source: '1 + 1' }] });
      expect(props.cells[0]?.kind).toBe('code');
      expect(props.cells[0]?.status).toBe('idle');
    });

    it('rejects unknown kernels', () => {
      expect(notebookPropsSchema.safeParse({ kernel: 'ruby' }).success).toBe(false);
    });
  });

  describe('spec', () => {
    it('derives cell counts', () => {
      const cells = [
        { id: 'a', kind: 'code' },
        { id: 'b', kind: 'markdown' },
        { id: 'c', kind: 'code' },
      ];
      expect(notebookSpec.derived.cellCount({ cells })).toBe(3);
      expect(notebookSpec.derived.codeCells({ cells })).toBe(2);
      expect(notebookSpec.derived.hasCells({ cells })).toBe(true);
      expect(notebookSpec.derived.hasCells({})).toBe(false);
    });

    it('derives edit and error flags', () => {
      expect(notebookSpec.derived.canEdit({ readOnly: false })).toBe(true);
      expect(notebookSpec.derived.canEdit({ readOnly: true })).toBe(false);
      expect(notebookSpec.derived.isCollaborative({ collaborative: true })).toBe(true);
      expect(notebookSpec.derived.hasError({ error: 'boom' })).toBe(true);
    });
  });

  describe('component contract', () => {
    it('exposes data-driven, interactive, and collaborating capabilities', () => {
      expect(Object.keys(NotebookComponent.capabilities)).toEqual(
        expect.arrayContaining([
          'data-driven',
          'schema',
          'interactive',
          'collaborating',
          'ai-enabling',
        ])
      );
    });

    it('provides AI hints', () => {
      expect(NotebookComponent.ai.variants).toContain('collaborative');
      expect(NotebookComponent.ai.performance.virtualize).toBe(true);
    });

    it('registers cleanly in the component registry', () => {
      const registry = new ComponentRegistry();
      registry.registerComponent(NotebookComponent);
      expect(registry.getComponent('notebook')).toBe(NotebookComponent);
    });
  });
});
